-- E02.10.5 - ensaio, com ROLLBACK, do procedimento de encerramento do #1023.
--
-- Premissa: a migration 0153 ja foi aplicada na copia local isolada. Este
-- ensaio prova, dentro de uma transacao revertida:
--   1. o procedimento exige admin;
--   2. recusa pedido que nao esta na whitelist (mesmo sendo registro de teste);
--   3. recusa pedido que nao esta marcado como teste;
--   4. recusa valor divergente da autorizacao;
--   5. encerra o #1023 estornando pela RPC oficial, cancelando a reserva sem
--      criar movimento fisico e mantendo trilha/historico/auditoria;
--   6. e idempotente por chave e por pedido.
--
-- O ensaio termina com ROLLBACK: o #1023 volta a recebido/pago com reserva
-- ativa. O encerramento definitivo e feito por
-- scripts/homologacao-pg17/encerrar-pedido-1023-e02-10-5.sql.
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'ensaio exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;
END;
$$;

BEGIN;

CREATE TEMP TABLE _snap_1023_0153 ON COMMIT DROP AS
SELECT
  (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e) AS pagamentos,
  (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
     FROM public.reservas_estoque r) AS reservas,
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT count(*) FROM public.pedido_status_historico) AS historicos,
  (SELECT count(*) FROM public.admin_logs) AS logs;

CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHA: %', p_msg; END IF;
END $$;

DO $ensaio$
DECLARE
  v_admin uuid;
  v_nao_admin uuid;
  v_antes record;
  v_ped uuid;
  v_ped1013 uuid;
  v_res uuid;
  v_pag uuid;
  v_valor bigint;
  v_saida jsonb;
  v_id uuid;
  v_chave uuid := gen_random_uuid();
  v_chave_pedido uuid := gen_random_uuid();
BEGIN
  SELECT * INTO STRICT v_antes FROM _snap_1023_0153;

  SELECT user_id INTO v_admin
    FROM public.user_roles WHERE role = 'admin' ORDER BY id LIMIT 1;
  -- A copia local possui apenas o administrador; para o teste de permissao
  -- usamos um uuid sem papel atribuido.
  v_nao_admin := gen_random_uuid();
  IF v_admin IS NULL THEN RAISE EXCEPTION 'FALHA: administrador ausente'; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT id INTO v_ped FROM public.pedidos WHERE numero = 1023;
  SELECT id INTO v_ped1013 FROM public.pedidos WHERE numero = 1013;
  SELECT r.id INTO v_res
    FROM public.reservas_estoque r
   WHERE r.pedido_id = v_ped AND r.status = 'ativa';
  SELECT e.id, e.valor_centavos INTO v_pag, v_valor
    FROM public.pedido_pagamento_eventos e
   WHERE e.pedido_id = v_ped AND e.tipo = 'pagamento'
   ORDER BY e.created_at LIMIT 1;
  PERFORM pg_temp.assert_true(v_ped IS NOT NULL, '#1023 ausente');
  PERFORM pg_temp.assert_true(v_ped1013 IS NOT NULL, '#1013 ausente');
  PERFORM pg_temp.assert_true(v_res IS NOT NULL, 'reserva ativa do #1023 ausente');
  PERFORM pg_temp.assert_true(v_pag IS NOT NULL, 'pagamento do #1023 ausente');
  PERFORM pg_temp.assert_true(v_valor = 85, 'pagamento do #1023 deveria ser 85 centavos');

  -- 1. Permissao: somente admin.
  PERFORM set_config('request.jwt.claim.sub', v_nao_admin::text, true);
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped, 'E02.10.5 ensaio permissao', NULL, gen_random_uuid());
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'permissao_negada',
    'nao-admin deveria ser recusado');
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- 2. Whitelist: pedido de teste fora da whitelist nao pode usar o atalho.
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped1013, 'E02.10.5 ensaio whitelist', NULL, gen_random_uuid());
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'pedido_nao_autorizado',
    '#1013 deveria ser recusado pela whitelist');

  -- 3. Marca de teste obrigatoria.
  DELETE FROM public.registros_teste WHERE pedido_id = v_ped1013;
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped1013, 'E02.10.5 ensaio marca', NULL, gen_random_uuid());
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'pedido_nao_teste',
    '#1013 sem marca deveria ser recusado');
  -- A marca e restaurada pelo ROLLBACK; nao ha restauracao manual.

  -- 4. Valor divergente da autorizacao.
  UPDATE public.encerramentos_teste_autorizados
     SET total_centavos = 86 WHERE pedido_id = v_ped;
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped, 'E02.10.5 ensaio valor', NULL, gen_random_uuid());
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'valor_divergente_da_autorizacao',
    'valor divergente deveria ser recusado');
  UPDATE public.encerramentos_teste_autorizados
     SET total_centavos = 85 WHERE pedido_id = v_ped;

  -- 5. Encerramento efetivo.
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped,
    'E02.10.5 ensaio: encerramento de pedido de teste com reserva sem proveniencia',
    'ensaio local com rollback; pagamento de teste de 0,85',
    v_chave);
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'encerrado',
    'encerramento do #1023 deveria concluir: ' || coalesce(v_saida::text, 'null'));
  v_id := (v_saida->>'id')::uuid;

  PERFORM pg_temp.assert_true(public.pedido_e_registro_teste(v_ped),
    '#1023 deve continuar marcado como teste');
  PERFORM pg_temp.assert_true((SELECT status FROM public.pedidos WHERE id = v_ped) = 'cancelado',
    '#1023 deveria ficar cancelado');
  PERFORM pg_temp.assert_true((SELECT pagamento_status FROM public.pedidos WHERE id = v_ped) = 'reembolsado',
    '#1023 deveria ficar reembolsado');
  PERFORM pg_temp.assert_true((SELECT status FROM public.reservas_estoque WHERE id = v_res) = 'cancelada',
    'reserva deveria ficar cancelada');
  PERFORM pg_temp.assert_true(
    (SELECT coalesce(sum(CASE WHEN tipo='pagamento' THEN valor_centavos ELSE -valor_centavos END),0)
       FROM public.pedido_pagamento_eventos WHERE pedido_id = v_ped) = 0,
    'ledger do #1023 deveria fechar em zero');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.encerramentos_teste_reserva WHERE id = v_id) = 1,
    'trilha do encerramento ausente');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.pedido_status_historico
      WHERE pedido_id = v_ped AND para_status = 'cancelado') >= 1,
    'historico de status ausente');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.admin_logs
      WHERE acao = 'pedido_teste_reserva_sem_proveniencia_encerrado') = 1,
    'auditoria do encerramento ausente');

  -- Nenhum movimento fisico novo.
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_mov) = v_antes.mov,
    'estoque_mov nao pode mudar');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.estoque_movimentacoes) = v_antes.movs,
    'estoque_movimentacoes nao pode mudar');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.reserva_consumos) = v_antes.consumos,
    'reserva_consumos nao pode mudar');

  -- 6. Idempotencia.
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped, 'E02.10.5 ensaio repeticao', NULL, v_chave);
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'ja_encerrado',
    'repeticao pela mesma chave deveria ser idempotente');
  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped, 'E02.10.5 ensaio outro caminho', NULL, v_chave_pedido);
  PERFORM pg_temp.assert_true(v_saida->>'status' = 'ja_encerrado',
    'segunda chamada para o mesmo pedido deveria ser idempotente');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.encerramentos_teste_reserva WHERE pedido_id = v_ped) = 1,
    'nao pode haver mais de uma trilha para o mesmo pedido');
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
  IF (SELECT count(*) FROM public.encerramentos_teste_reserva) <> 0 THEN
    RAISE EXCEPTION 'FALHA: trilha do ensaio vazou';
  END IF;
END
$final$;

\echo E02105_0153_ENSAIO_COM_ROLLBACK_OK
