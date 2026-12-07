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
     OR to_regclass('public.reserva_proveniencia') IS NULL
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

-- Identidades verificadas no snapshot restaurado de 04/12.
CREATE TABLE IF NOT EXISTS public.reconciliacao_reservas_autorizadas (
  reserva_id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL UNIQUE
);
ALTER TABLE public.reconciliacao_reservas_autorizadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reconciliacao_reservas_autorizadas FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO public.reconciliacao_reservas_autorizadas(reserva_id, pedido_id) VALUES
  ('d6a15169-abb3-4e34-a334-ac9b01170496', '4ade1891-9062-43f1-8833-65386ffb8b7b'), -- #1013
  ('c5171d42-c6f3-468b-9935-9b69016cfd73', '781d8716-bf72-431c-97b6-648ce21a9df5'), -- #1014
  ('e31cf2f5-f977-4af0-b977-6ae94d8f0fc9', '780532a6-8b45-422b-8013-8ec4f66618f8'), -- #1015
  ('15ca5015-ba82-4215-a038-65b345bb4e0b', '6a9098f2-0fd2-48e8-85b1-849933045ccf'), -- #1016
  ('6c4c79e9-6384-486c-a325-b4c59d899d30', 'eb877d50-ed3a-47a7-bd85-e86fe04c1b4f'), -- #1017
  ('0861e0c1-b81f-4cc0-a67d-de8cbf88bb0d', '97292fd4-db2e-4e3c-97ff-829b4ba0ba75'), -- #1018
  ('9c81319a-8b9a-4576-87cc-3a3d85c656bb', '13f03c64-e495-40d8-801a-ef4c1ad40f48'), -- #1019
  ('0f7234fe-dd6d-4eba-96c9-52f2960c026c', '26349df6-f7a1-4307-9852-a352779187b8'), -- #1020
  ('5490578c-cc1f-4628-a1ee-0f51fb99bee7', '0742f975-e9d6-45e0-a8e0-2c5116252e9b'), -- #1021
  ('e73d6c29-e160-481c-bafa-f8bcc624c3a7', '42eb811d-58e0-4a7c-8550-28f2aa4678bc') -- #1022
ON CONFLICT (reserva_id) DO NOTHING;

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
  v_pedido_id uuid;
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

  SELECT pedido_id INTO v_pedido_id
    FROM public.reconciliacao_reservas_autorizadas WHERE reserva_id = p_reserva_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'reserva_nao_autorizada');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('0151:' || p_chave_idempotencia::text, 0));
  -- Mesma ordem de bloqueio da operação normal: pedido antes da reserva.
  SELECT status INTO v_pedido_status FROM public.pedidos WHERE id = v_pedido_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_inexistente');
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
  IF v_res.pedido_id IS DISTINCT FROM v_pedido_id THEN
    RETURN jsonb_build_object('status', 'reserva_nao_autorizada');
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
  IF EXISTS (SELECT 1 FROM public.reserva_proveniencia WHERE reserva_id = v_res.id) THEN
    RETURN jsonb_build_object('status', 'reserva_com_proveniencia');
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
        WHERE (referencia_id = v_res.pedido_id AND referencia_tipo = 'pedido')
           OR (referencia_id = v_res.id AND referencia_tipo = 'reserva_estoque')
     ) THEN
    RETURN jsonb_build_object('status', 'reserva_com_movimento_fisico');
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
