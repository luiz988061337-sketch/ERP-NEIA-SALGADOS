-- E02.10.5 - encerramento administrativo específico do pedido de teste #1023.
-- PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- O pedido #1023 é um registro de teste declarado pelo proprietário, com:
--   * produto identificado e reserva ativa;
--   * ausência de lote e de proveniência;
--   * pagamento de teste de R$ 0,85;
--   * nenhuma evidência de consumo físico.
--
-- O fluxo operacional normal (0093/0090) não consegue encerrá-lo: recusa
-- pedido pago e exige proveniência para liberar a reserva. Ampliar a 0151
-- misturaria reservas sem identidade física com reservas de produto real.
--
-- Esta migration cria uma via separada, restrita e auditável:
--   1. apenas pedidos marcados como teste na 0152 e previamente autorizados
--      na tabela `encerramentos_teste_autorizados` podem ser encerrados;
--   2. a reserva precisa estar ativa, com produto, sem lote, sem proveniência,
--      sem consumo e sem movimento físico de consumo;
--   3. o pagamento é estornado integralmente pela RPC financeira oficial
--      `estornar_pagamento_pedido`, sem transação externa;
--   4. o pedido vira `cancelado` + `reembolsado`, com histórico de status;
--   5. a reserva vira `cancelada`, sem criar movimento de estoque;
--   6. a trilha registra motivo, evidência, responsável, valores e chave
--      idempotente, sem apagar nada.
--
-- A reversão segura está em
-- scripts/homologacao-pg17/reverter-0153-encerramento-1023.sql.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.pedidos') IS NULL
     OR to_regclass('public.reservas_estoque') IS NULL
     OR to_regclass('public.reserva_consumos') IS NULL
     OR to_regclass('public.reserva_proveniencia') IS NULL
     OR to_regclass('public.estoque_mov') IS NULL
     OR to_regclass('public.estoque_movimentacoes') IS NULL
     OR to_regclass('public.pedido_pagamento_eventos') IS NULL
     OR to_regclass('public.pedido_status_historico') IS NULL
     OR to_regclass('public.admin_logs') IS NULL
     OR to_regclass('public.registros_teste') IS NULL
     OR to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: 0153 exige pedidos, reservas, ledger, historico, registros_teste e auth.users';
  END IF;
  IF to_regprocedure('public.has_role(uuid,public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.has_role';
  END IF;
  IF to_regprocedure('public.estornar_pagamento_pedido(uuid,bigint,text,text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.estornar_pagamento_pedido';
  END IF;
  IF to_regprocedure('public.pedido_e_registro_teste(uuid)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.pedido_e_registro_teste (0152)';
  END IF;
END;
$$;

-- Autorização explícita e única. A migration semeia somente o #1023, com o
-- valor de teste conferido. Nenhum cliente lê ou escreve esta tabela.
CREATE TABLE IF NOT EXISTS public.encerramentos_teste_autorizados (
  pedido_id uuid PRIMARY KEY,
  reserva_id uuid NOT NULL UNIQUE,
  total_centavos bigint NOT NULL CHECK (total_centavos > 0),
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.encerramentos_teste_autorizados IS
  'E02.10.5: whitelist imutável de pedidos de teste autorizados a usar o encerramento específico de reserva com produto e sem proveniência.';

INSERT INTO public.encerramentos_teste_autorizados (pedido_id, reserva_id, total_centavos, motivo)
VALUES (
  '0c54230e-93a4-49d2-ae16-d820293ce035',
  'a2a36054-68ad-4508-9e5c-2276da7e2988',
  85,
  'Pedido de teste declarado pelo proprietário em 05/12/2026; pagamento de R$ 0,85, reserva com produto e sem lote/proveniência, sem consumo físico.'
)
ON CONFLICT (pedido_id) DO NOTHING;

ALTER TABLE public.encerramentos_teste_autorizados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.encerramentos_teste_autorizados
  FROM PUBLIC, anon, authenticated, service_role;

-- Trilha do encerramento. Uma linha por pedido; nada é apagado.
CREATE TABLE IF NOT EXISTS public.encerramentos_teste_reserva (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  reserva_id uuid NOT NULL REFERENCES public.reservas_estoque(id) ON DELETE RESTRICT,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  status_pedido_anterior text NOT NULL,
  status_pagamento_anterior text NOT NULL,
  total_centavos bigint NOT NULL CHECK (total_centavos > 0),
  estornado_centavos bigint NOT NULL CHECK (estornado_centavos > 0),
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  evidencia text,
  responsavel uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  chave_idempotencia uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS encerramentos_teste_reserva_pedido_uk
  ON public.encerramentos_teste_reserva (pedido_id);
CREATE INDEX IF NOT EXISTS encerramentos_teste_reserva_data_idx
  ON public.encerramentos_teste_reserva (created_at DESC);

COMMENT ON TABLE public.encerramentos_teste_reserva IS
  'E02.10.5: trilha imutável do encerramento do pedido de teste #1023. Não movimenta estoque e preserva o ledger original com estorno oficial.';

ALTER TABLE public.encerramentos_teste_reserva ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.encerramentos_teste_reserva
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.encerrar_pedido_teste_reserva_sem_proveniencia(
  p_pedido_id uuid,
  p_motivo text,
  p_evidencia text,
  p_chave_idempotencia uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_ator uuid := auth.uid();
  v_ped public.pedidos%ROWTYPE;
  v_res public.reservas_estoque%ROWTYPE;
  v_aut public.encerramentos_teste_autorizados%ROWTYPE;
  v_existente public.encerramentos_teste_reserva%ROWTYPE;
  v_evento record;
  v_resta bigint;
  v_pago bigint;
  v_total_centavos bigint;
  v_estornado bigint := 0;
  v_saida jsonb;
  v_movimentos_consumo integer;
  v_reservas integer;
  v_id uuid;
  v_outro_pedido uuid;
BEGIN
  IF v_ator IS NULL OR NOT public.has_role(v_ator, 'admin') THEN
    RETURN jsonb_build_object('status', 'permissao_negada');
  END IF;
  IF p_pedido_id IS NULL OR p_chave_idempotencia IS NULL
     OR p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('0153:' || p_chave_idempotencia::text, 0));
  SELECT * INTO v_ped FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_inexistente');
  END IF;

  -- Idempotência por chave e por pedido, após aguardar um encerramento concorrente.
  SELECT * INTO v_existente
    FROM public.encerramentos_teste_reserva
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_existente.pedido_id = p_pedido_id THEN
      RETURN jsonb_build_object(
        'status', 'ja_encerrado',
        'id', v_existente.id,
        'pedido_id', p_pedido_id,
        'reserva_id', v_existente.reserva_id
      );
    END IF;
    RETURN jsonb_build_object('status', 'idempotencia_divergente');
  END IF;
  SELECT pedido_id INTO v_outro_pedido
    FROM public.encerramentos_teste_reserva
   WHERE pedido_id = p_pedido_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'ja_encerrado',
      'pedido_id', p_pedido_id,
      'reserva_id', (SELECT reserva_id FROM public.encerramentos_teste_reserva WHERE pedido_id = p_pedido_id)
    );
  END IF;


  -- O pedido precisa ser registro de teste pela 0152 e estar na whitelist.
  IF NOT public.pedido_e_registro_teste(p_pedido_id) THEN
    RETURN jsonb_build_object('status', 'pedido_nao_teste');
  END IF;
  SELECT * INTO v_aut
    FROM public.encerramentos_teste_autorizados
   WHERE pedido_id = v_ped.id AND ativo;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_nao_autorizado', 'numero', v_ped.numero);
  END IF;
  v_total_centavos := round(v_ped.total * 100)::bigint;
  IF v_total_centavos <> v_aut.total_centavos THEN
    RETURN jsonb_build_object(
      'status', 'valor_divergente_da_autorizacao',
      'numero', v_ped.numero,
      'total_centavos', v_total_centavos,
      'autorizado_centavos', v_aut.total_centavos
    );
  END IF;
  IF v_ped.status NOT IN ('recebido', 'pronto', 'entregue') THEN
    RETURN jsonb_build_object('status', 'estado_invalido', 'pedido_status', v_ped.status);
  END IF;
  IF v_ped.pagamento_status <> 'pago' THEN
    RETURN jsonb_build_object('status', 'estado_invalido', 'pagamento_status', v_ped.pagamento_status);
  END IF;

  -- Uma única reserva ativa, com produto real, sem lote e sem proveniência.
  SELECT count(*) INTO v_reservas
    FROM public.reservas_estoque WHERE pedido_id = v_ped.id AND status = 'ativa';
  IF v_reservas <> 1 THEN
    RETURN jsonb_build_object('status', 'reserva_invalida', 'motivo', 'reservas_ativas', 'quantidade', v_reservas);
  END IF;
  SELECT * INTO v_res
    FROM public.reservas_estoque
   WHERE id = v_aut.reserva_id AND pedido_id = v_ped.id AND status = 'ativa'
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'reserva_nao_autorizada');
  END IF;
  IF v_res.produto_id IS NULL THEN
    RETURN jsonb_build_object('status', 'reserva_invalida', 'motivo', 'sem_produto');
  END IF;
  IF v_res.lote_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'reserva_com_lote', 'lote_id', v_res.lote_id);
  END IF;
  IF EXISTS (SELECT 1 FROM public.reserva_proveniencia rp WHERE rp.reserva_id = v_res.id) THEN
    RETURN jsonb_build_object('status', 'reserva_com_proveniencia');
  END IF;
  IF EXISTS (SELECT 1 FROM public.reserva_consumos rc WHERE rc.reserva_id = v_res.id)
     OR EXISTS (SELECT 1 FROM public.reserva_consumos rc WHERE rc.pedido_id = v_ped.id) THEN
    RETURN jsonb_build_object('status', 'reserva_com_consumo');
  END IF;
  -- Movimento físico de consumo é proibido. O movimento de criação da própria
  -- reserva (`referencia_tipo='reserva_estoque'`) é aceito como parte do estado
  -- original, mas nunca é apagado nem compensado por movimento fictício.
  SELECT count(*) INTO v_movimentos_consumo
    FROM public.estoque_movimentacoes m
   WHERE (m.referencia_id = v_ped.id AND m.referencia_tipo = 'pedido')
      OR (m.referencia_id = v_res.id
          AND m.referencia_tipo = 'reserva_estoque'
          AND m.tipo <> 'reserva');
  IF v_movimentos_consumo > 0 THEN
    RETURN jsonb_build_object('status', 'reserva_com_movimento_fisico');
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.estoque_mov WHERE motivo = 'pedido:' || v_ped.id::text
  ) THEN
    RETURN jsonb_build_object('status', 'reserva_com_movimento_fisico');
  END IF;

  -- Pagamento líquido deve corresponder ao total autorizado.
  SELECT coalesce(sum(CASE WHEN tipo = 'pagamento' THEN valor_centavos ELSE -valor_centavos END), 0)
    INTO v_pago
    FROM public.pedido_pagamento_eventos
   WHERE pedido_id = v_ped.id;
  IF v_pago <= 0 OR v_pago <> v_total_centavos THEN
    RETURN jsonb_build_object(
      'status', 'pagamento_inconsistente',
      'liquido_centavos', v_pago,
      'total_centavos', v_total_centavos
    );
  END IF;

  -- Estorno integral de cada recebimento pela RPC oficial.
  FOR v_evento IN
    SELECT e.id, e.valor_centavos,
           coalesce((
             SELECT sum(x.valor_centavos)
               FROM public.pedido_pagamento_eventos x
              WHERE x.tipo = 'estorno' AND x.pagamento_id = e.id
           ), 0) AS estornado
      FROM public.pedido_pagamento_eventos e
     WHERE e.pedido_id = v_ped.id AND e.tipo = 'pagamento'
     ORDER BY e.created_at, e.id
  LOOP
    v_resta := v_evento.valor_centavos - v_evento.estornado;
    IF v_resta > 0 THEN
      v_saida := public.estornar_pagamento_pedido(
        v_evento.id,
        v_resta,
        btrim(p_motivo),
        format('e02.10.5:estorno:%s:%s', v_ped.id, v_evento.id)
      );
      IF coalesce(v_saida->>'status', '') NOT IN ('estornado', 'repetido') THEN
        RAISE EXCEPTION 'estorno oficial recusado no pedido %: %', v_ped.numero, v_saida;
      END IF;
      v_estornado := v_estornado + v_resta;
    END IF;
  END LOOP;
  IF v_estornado <= 0 THEN
    RETURN jsonb_build_object('status', 'pagamento_inconsistente', 'motivo', 'nada_a_estornar');
  END IF;

  -- Estado final do pedido, da reserva e histórico.
  UPDATE public.pedidos
     SET pagamento_status = 'reembolsado',
         status = 'cancelado'
   WHERE id = v_ped.id;
  UPDATE public.reservas_estoque
     SET status = 'cancelada'
   WHERE id = v_res.id AND status = 'ativa';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'encerrar_pedido_teste_reserva: reserva % mudou durante o encerramento', v_res.id;
  END IF;

  INSERT INTO public.pedido_status_historico (pedido_id, de_status, para_status, actor, motivo)
  VALUES (
    v_ped.id,
    v_ped.status,
    'cancelado',
    v_ator,
    left('E02.10.5: encerramento de pedido de teste com estorno integral do pagamento de teste e cancelamento da reserva sem lote/proveniência. ' || btrim(p_motivo), 1000)
  );

  INSERT INTO public.encerramentos_teste_reserva (
    pedido_id, reserva_id, produto_id, status_pedido_anterior,
    status_pagamento_anterior, total_centavos, estornado_centavos,
    motivo, evidencia, responsavel, chave_idempotencia
  ) VALUES (
    v_ped.id, v_res.id, v_res.produto_id, v_ped.status::text,
    v_ped.pagamento_status::text, v_total_centavos, v_estornado,
    btrim(p_motivo), left(coalesce(p_evidencia, ''), 2000), v_ator,
    p_chave_idempotencia
  ) RETURNING id INTO v_id;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (
    v_ator,
    'pedido_teste_reserva_sem_proveniencia_encerrado',
    jsonb_build_object(
      'encerramento_id', v_id,
      'pedido_id', v_ped.id,
      'pedido_numero', v_ped.numero,
      'reserva_id', v_res.id,
      'produto_id', v_res.produto_id,
      'total_centavos', v_total_centavos,
      'estornado_centavos', v_estornado,
      'movimento_fisico', false,
      'motivo', btrim(p_motivo)
    )::text
  );

  RETURN jsonb_build_object(
    'status', 'encerrado',
    'id', v_id,
    'pedido_id', v_ped.id,
    'pedido_numero', v_ped.numero,
    'reserva_id', v_res.id,
    'total_centavos', v_total_centavos,
    'estornado_centavos', v_estornado
  );
END;
$$;

REVOKE ALL ON FUNCTION public.encerrar_pedido_teste_reserva_sem_proveniencia(uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.encerrar_pedido_teste_reserva_sem_proveniencia(uuid, text, text, uuid)
  TO authenticated;

COMMIT;
