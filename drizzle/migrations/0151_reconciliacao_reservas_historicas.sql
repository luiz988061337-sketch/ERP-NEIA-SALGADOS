-- E02.10.4 - reconciliação administrativa auditável de reservas históricas.
-- PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Objetivo: encerrar reservas históricas inconsistentes (pedido entregue/pronto/
-- recebido, reserva ativa sem produto e sem lote) sem criar movimentação física,
-- sem liberar estoque desconhecido e sem alterar pedidos, pagamentos ou ledger.
--
-- A decisão é individual e registra motivo, responsável, reserva original,
-- pedido, estado anterior/novo, evidência e chave idempotente. A reserva não é
-- apagada; apenas passa de 'ativa' para 'cancelada'. A reversão segura está em
-- scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.reservas_estoque') IS NULL
     OR to_regclass('public.pedidos') IS NULL
     OR to_regclass('public.reserva_consumos') IS NULL
     OR to_regclass('public.estoque_mov') IS NULL
     OR to_regclass('public.estoque_movimentacoes') IS NULL
     OR to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: 0151 exige reservas_estoque, pedidos, reserva_consumos, estoque e auth.users';
  END IF;
  IF to_regprocedure('public.has_role(uuid,public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.has_role';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.reconciliacao_reservas_historicas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL REFERENCES public.reservas_estoque(id) ON DELETE RESTRICT,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  status_anterior text NOT NULL CHECK (status_anterior = 'ativa'),
  status_novo text NOT NULL CHECK (status_novo = 'cancelada'),
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  responsavel uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  evidencia text,
  chave_idempotencia uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reconciliacao_reservas_pedido_idx
  ON public.reconciliacao_reservas_historicas (pedido_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS reconciliacao_reservas_reserva_uk
  ON public.reconciliacao_reservas_historicas (reserva_id);

COMMENT ON TABLE public.reconciliacao_reservas_historicas IS
  'Trilha imutável de encerramento administrativo de reservas históricas sem identidade física. Não movimenta estoque nem altera pagamentos.';

ALTER TABLE public.reconciliacao_reservas_historicas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.reconciliacao_reservas_historicas
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reconciliar_reserva_historica(
  p_reserva_id uuid,
  p_motivo text,
  p_chave_idempotencia uuid,
  p_evidencia text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_ator uuid := auth.uid();
  v_res public.reservas_estoque%ROWTYPE;
  v_pedido_status public.order_status;
  v_existente public.reconciliacao_reservas_historicas%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_ator IS NULL OR NOT public.has_role(v_ator, 'admin') THEN
    RETURN jsonb_build_object('status', 'permissao_negada');
  END IF;
  IF p_reserva_id IS NULL OR p_chave_idempotencia IS NULL
     OR p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;

  SELECT * INTO v_existente
    FROM public.reconciliacao_reservas_historicas
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_existente.reserva_id = p_reserva_id THEN
      RETURN jsonb_build_object(
        'status', 'ja_reconciliada',
        'id', v_existente.id,
        'reserva_id', v_existente.reserva_id,
        'pedido_id', v_existente.pedido_id
      );
    END IF;
    RETURN jsonb_build_object('status', 'idempotencia_divergente');
  END IF;

  SELECT * INTO v_res FROM public.reservas_estoque WHERE id = p_reserva_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'reserva_inexistente');
  END IF;
  IF v_res.status = 'cancelada' THEN
    RETURN jsonb_build_object('status', 'ja_cancelada', 'reserva_id', v_res.id);
  END IF;
  IF v_res.status <> 'ativa' THEN
    RETURN jsonb_build_object('status', 'status_invalido', 'atual', v_res.status);
  END IF;
  IF v_res.produto_id IS NOT NULL OR v_res.lote_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'reserva_com_identidade_fisica',
      'produto_id', v_res.produto_id,
      'lote_id', v_res.lote_id
    );
  END IF;
  IF EXISTS (SELECT 1 FROM public.reserva_consumos WHERE reserva_id = p_reserva_id)
     OR EXISTS (SELECT 1 FROM public.reserva_consumos WHERE pedido_id = v_res.pedido_id) THEN
    RETURN jsonb_build_object('status', 'reserva_com_consumo');
  END IF;
  IF EXISTS (
       SELECT 1 FROM public.estoque_mov
        WHERE motivo = 'pedido:' || v_res.pedido_id::text
     )
     OR EXISTS (
       SELECT 1 FROM public.estoque_movimentacoes
        WHERE referencia_id = v_res.pedido_id AND referencia_tipo = 'pedido'
     ) THEN
    RETURN jsonb_build_object('status', 'reserva_com_movimento_fisico');
  END IF;

  SELECT status INTO v_pedido_status FROM public.pedidos WHERE id = v_res.pedido_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_inexistente');
  END IF;
  IF v_pedido_status NOT IN ('entregue', 'pronto', 'recebido') THEN
    RETURN jsonb_build_object('status', 'pedido_em_estado_nao_reconciliavel', 'atual', v_pedido_status);
  END IF;

  UPDATE public.reservas_estoque
     SET status = 'cancelada'
   WHERE id = p_reserva_id AND status = 'ativa';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reconciliar_reserva_historica: reserva % mudou durante a reconciliação', p_reserva_id;
  END IF;

  INSERT INTO public.reconciliacao_reservas_historicas
    (reserva_id, pedido_id, status_anterior, status_novo, motivo, responsavel, evidencia, chave_idempotencia)
  VALUES
    (p_reserva_id, v_res.pedido_id, 'ativa', 'cancelada', btrim(p_motivo), v_ator,
     left(coalesce(p_evidencia, ''), 1000), p_chave_idempotencia)
  RETURNING id INTO v_id;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (v_ator, 'reserva_historica_reconciliada',
          jsonb_build_object('reconciliacao_id', v_id, 'reserva_id', p_reserva_id,
                             'pedido_id', v_res.pedido_id, 'motivo', btrim(p_motivo))::text);

  RETURN jsonb_build_object(
    'status', 'reconciliada',
    'id', v_id,
    'reserva_id', p_reserva_id,
    'pedido_id', v_res.pedido_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconciliar_reserva_historica(uuid, text, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reconciliar_reserva_historica(uuid, text, uuid, text)
  TO authenticated;

COMMIT;
