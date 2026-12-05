-- E02.10.4 - ensaio do cancelamento operacional do pedido #1023.
--
-- O proprietario aprovou preparar o cancelamento do #1023 pelo fluxo
-- operacional normal. Este ensaio prova, em transacao revertida, que:
--   1. `cancelar_pedido_atomico` recusa pedido pago (pagamento_nao_elegivel);
--   2. mesmo apos o estorno sancionado e o reembolso, a liberacao da reserva
--      e recusada com `reconciliacao_pendente` porque a reserva ativa nao tem
--      proveniencia registrada (reserva_proveniencia vazia);
--   3. nenhum movimento fisico e criado e o pedido permanece intocado ao final.
--
-- O ensaio termina com ROLLBACK: o #1023 continua recebido, pago e com a
-- reserva ativa. Nenhuma gravacao e publicada.
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'ensaio exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;
END;
$$;

BEGIN;

CREATE TEMP TABLE _snap_1023 ON COMMIT DROP AS
SELECT
  (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e) AS pagamentos,
  (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
     FROM public.reservas_estoque r) AS reservas,
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos;

CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHA: %', p_msg; END IF;
END $$;

DO $ensaio$
DECLARE
  v_admin uuid;
  v_antes record;
  v_ped uuid;
  v_res uuid;
  v_pag uuid;
  v_saida jsonb;
  v_lib jsonb;
BEGIN
  SELECT * INTO STRICT v_antes FROM _snap_1023;

  SELECT user_id INTO v_admin
    FROM public.user_roles WHERE role = 'admin' ORDER BY id LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'FALHA: administrador ausente'; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT id INTO v_ped FROM public.pedidos WHERE numero = 1023;
  SELECT r.id INTO v_res
    FROM public.reservas_estoque r
   WHERE r.pedido_id = v_ped AND r.status = 'ativa';
  SELECT e.id INTO v_pag
    FROM public.pedido_pagamento_eventos e
   WHERE e.pedido_id = v_ped AND e.tipo = 'pagamento'
   ORDER BY e.created_at LIMIT 1;

  PERFORM pg_temp.assert_true(v_ped IS NOT NULL, 'pedido #1023 ausente');
  PERFORM pg_temp.assert_true(v_res IS NOT NULL, 'reserva ativa do #1023 ausente');
  PERFORM pg_temp.assert_true(v_pag IS NOT NULL, 'pagamento do #1023 ausente');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.reserva_proveniencia rp WHERE rp.reserva_id = v_res) = 0,
    'premissa: reserva do #1023 sem proveniencia');

  -- 1. O fluxo operacional normal recusa pedido pago.
  v_saida := public.cancelar_pedido_atomico(v_ped, 'E02.10.4: ensaio do fluxo operacional normal do #1023');
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'pagamento_nao_elegivel',
    'fluxo normal deveria recusar pedido pago');
  PERFORM pg_temp.assert_true((SELECT status FROM public.pedidos WHERE id = v_ped) = 'recebido',
    'pedido nao pode mudar na recusa');

  -- 2. Saida financeira sancionada: estorno integral + reembolsado.
  v_saida := public.estornar_pagamento_pedido(
    v_pag, 85,
    'E02.10.4: ensaio de estorno do #1023, sem transacao externa',
    'e02.10.4:ensaio:estorno:1023');
  PERFORM pg_temp.assert_true(coalesce(v_saida->>'status','') IN ('estornado','repetido'),
    'estorno do #1023 deveria ser aceito');

  UPDATE public.pedidos SET pagamento_status = 'reembolsado' WHERE id = v_ped;
  UPDATE public.pedidos SET status = 'cancelado' WHERE id = v_ped;

  v_lib := public.liberar_pedido_atomico(v_ped);
  PERFORM pg_temp.assert_true(
    v_lib->>'status' = 'reconciliacao_pendente' AND (v_lib->>'reservas')::int >= 1,
    'liberacao deveria recusar reserva ativa sem proveniencia');

  -- 3. A reserva continua ativa; nenhum movimento fisico foi criado.
  PERFORM pg_temp.assert_true((SELECT status FROM public.reservas_estoque WHERE id = v_res) = 'ativa',
    'reserva deveria continuar ativa no ensaio');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_mov) = v_antes.mov,
    'estoque_mov nao pode mudar');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_movimentacoes) = v_antes.movs,
    'estoque_movimentacoes nao pode mudar');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.reserva_consumos) = v_antes.consumos,
    'reserva_consumos nao pode mudar');
  PERFORM pg_temp.assert_true(
    (SELECT coalesce(sum(CASE WHEN tipo='pagamento' THEN valor_centavos ELSE -valor_centavos END),0)
       FROM public.pedido_pagamento_eventos WHERE pedido_id = v_ped) = 0,
    'ledger do #1023 deveria fechar em zero no ensaio');
END
$ensaio$;

ROLLBACK;

-- Fora da transacao, o #1023 precisa estar exatamente como antes do ensaio.
DO $final$
DECLARE
  v_ped uuid;
BEGIN
  SELECT id INTO v_ped FROM public.pedidos WHERE numero = 1023;
  IF (SELECT status FROM public.pedidos WHERE id = v_ped) <> 'recebido' THEN
    RAISE EXCEPTION 'FALHA: #1023 nao voltou a recebido';
  END IF;
  IF (SELECT pagamento_status FROM public.pedidos WHERE id = v_ped) <> 'pago' THEN
    RAISE EXCEPTION 'FALHA: #1023 nao voltou a pago';
  END IF;
  IF (SELECT count(*) FROM public.reservas_estoque WHERE pedido_id = v_ped AND status = 'ativa') <> 1 THEN
    RAISE EXCEPTION 'FALHA: reserva do #1023 nao voltou a ativa';
  END IF;
  IF (SELECT count(*) FROM public.pedido_pagamento_eventos
       WHERE pedido_id = v_ped AND tipo = 'estorno' AND chave_idempotencia = 'e02.10.4:ensaio:estorno:1023') <> 0 THEN
    RAISE EXCEPTION 'FALHA: estorno do ensaio vazou';
  END IF;
END
$final$;

\echo E02104_1023_BLOQUEIO_OPERACIONAL_CONFIRMADO_COM_ROLLBACK_OK
