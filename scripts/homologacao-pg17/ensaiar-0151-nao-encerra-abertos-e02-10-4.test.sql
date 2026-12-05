-- E02.10.4 - ensaio das guardas da 0151: nao encerra pedido em aberto,
-- nao toca reserva com identidade fisica, nao cria movimento ou receita.
-- Executa tudo em transacao e reverte. Somente banco local isolado.
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'ensaio exige copia restaurada local isolada (socket)';
  END IF;
END;
$$;
BEGIN;
CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHA: %', p_msg; END IF;
END $$;

CREATE TEMP TABLE _snap AS
SELECT
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT count(*) FROM public.pedido_pagamento_eventos) AS pagamentos,
  (SELECT count(*) FROM public.conta_pagamento_eventos) AS conta_eventos,
  (SELECT count(*) FROM public.caixa_sessoes) AS caixa,
  (SELECT md5(string_agg(concat_ws('~',id,pedido_id,produto_id,lote_id,quantidade,status,created_at),'|' ORDER BY id)) FROM public.reservas_estoque) AS reservas_identidade,
  (SELECT md5(string_agg(p::text,'|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT sum(valor_centavos) FROM public.pedido_pagamento_eventos WHERE pedido_id IN (
     SELECT id FROM public.pedidos WHERE numero BETWEEN 1013 AND 1022)) AS recebido_dez;

CREATE TEMP TABLE _origem AS
SELECT id, numero, status FROM public.pedidos WHERE numero = 1019;

DO $$
DECLARE
  v_admin uuid;
  v_outro uuid := '00000000-0000-4000-8000-0000000000ff'::uuid;
  v_reserva1013 uuid;
  v_reserva1019 uuid;
  v_reserva1023 uuid;
  v_status1019 public.order_status;
  v_resultado jsonb;
  v_antes record;
BEGIN
  SELECT * INTO STRICT v_antes FROM _snap;
  SELECT user_id INTO v_admin FROM public.user_roles WHERE role='admin' ORDER BY id LIMIT 1;
  SELECT r.id INTO v_reserva1013 FROM public.reservas_estoque r
    JOIN public.pedidos p ON p.id = r.pedido_id WHERE p.numero = 1013;
  SELECT r.id INTO v_reserva1019 FROM public.reservas_estoque r
    JOIN public.pedidos p ON p.id = r.pedido_id WHERE p.numero = 1019;
  SELECT r.id INTO v_reserva1023 FROM public.reservas_estoque r
    JOIN public.pedidos p ON p.id = r.pedido_id WHERE p.numero = 1023;
  IF v_admin IS NULL OR v_reserva1013 IS NULL
     OR v_reserva1019 IS NULL OR v_reserva1023 IS NULL THEN
    RAISE EXCEPTION 'FALHA: dados de ensaio ausentes';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- 1. Pedido efetivamente em aberto nao pode ser encerrado.
  SELECT status INTO v_status1019 FROM public.pedidos WHERE id = (SELECT id FROM _origem);
  UPDATE public.pedidos SET status = 'em_producao' WHERE id = (SELECT id FROM _origem);
  v_resultado := public.reconciliar_reserva_historica(
    v_reserva1019, 'ensaio: pedido em aberto', md5('ensaio:0151:aberto:1019')::uuid, 'ensaio local');
  PERFORM pg_temp.assert_true(v_resultado->>'status' = 'pedido_em_estado_nao_reconciliavel',
    'pedido em aberto recusado');
  PERFORM pg_temp.assert_true((SELECT status FROM public.reservas_estoque WHERE id = v_reserva1019) = 'ativa',
    'reserva do pedido aberto permanece ativa');
  UPDATE public.pedidos SET status = v_status1019 WHERE id = (SELECT id FROM _origem);

  -- 2. Reserva com identidade fisica (#1023) permanece intocada.
  v_resultado := public.reconciliar_reserva_historica(
    v_reserva1023, 'ensaio: identidade fisica', md5('ensaio:0151:1023')::uuid, 'ensaio local');
  PERFORM pg_temp.assert_true(v_resultado->>'status' = 'reserva_com_identidade_fisica',
    '#1023 com produto recusado');
  PERFORM pg_temp.assert_true((SELECT status FROM public.reservas_estoque WHERE id = v_reserva1023) = 'ativa',
    'reserva do #1023 permanece ativa');

  -- 3. Usuario sem papel admin nao encerra nada.
  PERFORM set_config('request.jwt.claim.sub', v_outro::text, true);
  v_resultado := public.reconciliar_reserva_historica(
    v_reserva1013, 'ensaio: sem permissao', md5('ensaio:0151:semperm')::uuid, 'ensaio local');
  PERFORM pg_temp.assert_true(v_resultado->>'status' = 'permissao_negada',
    'nao-admin recusado');
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- 4. Encerramento administrativo valido, com trilha e idempotencia.
  v_resultado := public.reconciliar_reserva_historica(
    v_reserva1013, 'ensaio: pedido entregue sem identidade fisica',
    md5('ensaio:0151:1013')::uuid, 'conferencia local');
  PERFORM pg_temp.assert_true(v_resultado->>'status' = 'reconciliada',
    'reserva historica reconciliada');
  PERFORM pg_temp.assert_true((SELECT status FROM public.reservas_estoque WHERE id = v_reserva1013) = 'cancelada',
    'reserva reconciliada fica cancelada');
  PERFORM pg_temp.assert_true(EXISTS (
    SELECT 1 FROM public.reconciliacao_reservas_historicas t
     WHERE t.reserva_id = v_reserva1013
       AND t.status_anterior = 'ativa' AND t.status_novo = 'cancelada'
       AND t.responsavel = v_admin
       AND btrim(t.motivo) <> '' AND t.chave_idempotencia = md5('ensaio:0151:1013')::uuid),
    'trilha com motivo, responsavel e reserva original');
  v_resultado := public.reconciliar_reserva_historica(
    v_reserva1013, 'ensaio: repeticao', md5('ensaio:0151:1013')::uuid, 'conferencia local');
  PERFORM pg_temp.assert_true(v_resultado->>'status' = 'ja_reconciliada',
    'repeticao idempotente');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.reconciliacao_reservas_historicas
      WHERE reserva_id = v_reserva1013) = 1, 'uma unica linha de trilha');

  -- 5. Nenhum movimento fisico ou financeiro ficticio.
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_mov) = v_antes.mov,
    'estoque_mov inalterado');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_movimentacoes) = v_antes.movs,
    'estoque_movimentacoes inalterado');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.reserva_consumos) = v_antes.consumos,
    'reserva_consumos inalterado');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.pedido_pagamento_eventos) = v_antes.pagamentos,
    'pagamentos inalterados');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.conta_pagamento_eventos) = v_antes.conta_eventos,
    'ledger de contas inalterado');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.caixa_sessoes) = v_antes.caixa,
    'caixa inalterado');
  PERFORM pg_temp.assert_true((SELECT md5(string_agg(p::text,'|' ORDER BY p.id)) FROM public.pedidos p) = v_antes.pedidos,
    'pedidos inalterados');
  PERFORM pg_temp.assert_true((SELECT sum(valor_centavos) FROM public.pedido_pagamento_eventos
      WHERE pedido_id IN (SELECT id FROM public.pedidos WHERE numero BETWEEN 1013 AND 1022))
      = v_antes.recebido_dez, 'recebido dos dez inalterado');
END;
$$;

-- As dez reservas historicas continuam ativas; apenas a #1013 do ensaio mudou
-- dentro desta transacao. A contagem externa deve permanecer 11 (dez + #1023).
DO $$
DECLARE
  v_ativas integer;
BEGIN
  SELECT count(*) INTO v_ativas FROM public.reservas_estoque WHERE status = 'ativa';
  PERFORM pg_temp.assert_true(v_ativas = 10, 'apos o ensaio: 10 ativas (9 dos dez + #1023)');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.reconciliacao_reservas_historicas) = 1,
    'trilha do ensaio isolada');
END;
$$;

ROLLBACK;
\echo E02104_0151_GUARDAS_COM_ROLLBACK_OK
