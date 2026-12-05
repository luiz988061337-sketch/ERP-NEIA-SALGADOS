-- E02.10.5 - encerramento definitivo do pedido de teste #1023 na copia local.
--
-- Requer a migration 0153 aplicada. Idempotente: pode ser reexecutado sem
-- duplicar trilha, estorno ou historico. Nao movimenta estoque e nao apaga o
-- ledger original (apenas acrescenta o estorno oficial).
--
-- Uso: psql -v ON_ERROR_STOP=1 -f este-arquivo
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'encerramento exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;
END;
$$;

BEGIN;

CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHA: %', p_msg; END IF;
END $$;

DO $encerrar$
DECLARE
  v_admin uuid;
  v_ped uuid;
  v_res uuid;
  v_saida jsonb;
BEGIN
  SELECT user_id INTO v_admin
    FROM public.user_roles WHERE role = 'admin' ORDER BY id LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'FALHA: administrador ausente'; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT id INTO v_ped FROM public.pedidos WHERE numero = 1023;
  IF v_ped IS NULL THEN RAISE EXCEPTION 'FALHA: pedido #1023 ausente'; END IF;
  SELECT r.id INTO v_res
    FROM public.reservas_estoque r
   WHERE r.pedido_id = v_ped AND r.status = 'ativa';

  v_saida := public.encerrar_pedido_teste_reserva_sem_proveniencia(
    v_ped,
    'E02.10.5: encerramento do pedido de teste #1023 com reserva sem proveniencia',
    'Executado na copia local isolada em 05/12/2026; pagamento de teste de R$ 0,85; sem consumo fisico.',
    'e0210500-0000-4000-8000-000000001023'::uuid);

  PERFORM pg_temp.assert_true(
    v_saida->>'status' IN ('encerrado', 'ja_encerrado'),
    'encerramento do #1023 falhou: ' || coalesce(v_saida::text, 'null'));

  PERFORM pg_temp.assert_true((SELECT status FROM public.pedidos WHERE id = v_ped) = 'cancelado',
    '#1023 deveria ficar cancelado');
  PERFORM pg_temp.assert_true((SELECT pagamento_status FROM public.pedidos WHERE id = v_ped) = 'reembolsado',
    '#1023 deveria ficar reembolsado');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.reservas_estoque WHERE pedido_id = v_ped AND status = 'ativa') = 0,
    '#1023 nao pode manter reserva ativa');
  PERFORM pg_temp.assert_true(
    (SELECT coalesce(sum(CASE WHEN tipo='pagamento' THEN valor_centavos ELSE -valor_centavos END),0)
       FROM public.pedido_pagamento_eventos WHERE pedido_id = v_ped) = 0,
    'ledger do #1023 deveria fechar em zero');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.encerramentos_teste_reserva WHERE pedido_id = v_ped) = 1,
    'trilha do encerramento deveria existir uma unica vez');
END
$encerrar$;

COMMIT;

\echo E02105_1023_ENCERRADO_OK
