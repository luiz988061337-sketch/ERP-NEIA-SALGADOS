-- E02.10.4 - ensaio da reconciliação administrativa na cópia restaurada.
-- Executar somente no clone isolado derivado da restauração integral.
-- Tudo roda em uma transação e termina com ROLLBACK: nenhum dado do clone
-- permanece alterado. A trilha e as reservas originais são preservadas.
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE _e02104_antes AS
SELECT
  (SELECT md5(string_agg(p::text,'|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT md5(string_agg(concat_ws('~',i.id,i.pedido_id,i.produto_id,i.nome,i.preco_unitario,i.quantidade),'|' ORDER BY i.id)) FROM public.pedido_itens i) AS itens,
  (SELECT md5(string_agg(e::text,'|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e) AS pagamentos,
  (SELECT md5(string_agg(concat_ws('~',r.id,r.pedido_id,r.produto_id,r.lote_id,r.quantidade,r.created_at),'|' ORDER BY r.id)) FROM public.reservas_estoque r) AS reservas_sem_status,
  (SELECT md5(string_agg(c::text,'|' ORDER BY c.id)) FROM public.caixa_sessoes c) AS caixa,
  (SELECT md5(string_agg(c::text,'|' ORDER BY c.id)) FROM public.contas c) AS contas,
  (SELECT md5(string_agg(e::text,'|' ORDER BY e.id)) FROM public.conta_pagamento_eventos e) AS conta_eventos,
  (SELECT count(*) FROM public.estoque_mov) AS estoque_mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS estoque_movimentacoes,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT count(*) FROM public.reservas_estoque WHERE status='ativa') AS ativas,
  (SELECT count(*) FROM public.reservas_estoque WHERE status='cancelada') AS canceladas;

DO $$
DECLARE
  v_admin uuid;
  v_res record;
  v_r jsonb;
  v_chave uuid;
  v_audit integer;
  v_ativas integer;
  v_canceladas integer;
  v_fisica record;
  v_antes _e02104_antes%ROWTYPE;
  v_pedidos text;
  v_itens text;
  v_pagamentos text;
  v_reservas text;
  v_caixa text;
  v_contas text;
  v_conta_eventos text;
BEGIN
  IF current_setting('data_directory') <> '/tmp/neia-e02103/data'
     OR current_setting('cron.launch_active_jobs', true) <> 'off' THEN
    RAISE EXCEPTION 'ensaio_exige_copia_restaurada_isolada';
  END IF;

  SELECT user_id INTO STRICT v_admin
    FROM public.user_roles WHERE role='admin' ORDER BY user_id LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT * INTO STRICT v_antes FROM _e02104_antes;

  IF (SELECT count(*) FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
       WHERE p.numero BETWEEN 1013 AND 1022 AND r.status='ativa') <> 10 THEN
    RAISE EXCEPTION 'esperadas_dez_reservas_ativas';
  END IF;

  FOR v_res IN
    SELECT r.id, r.pedido_id, p.numero
      FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
     WHERE p.numero BETWEEN 1013 AND 1022 AND r.status='ativa'
     ORDER BY p.numero
  LOOP
    v_chave := md5('e02104:reconciliacao:' || v_res.id::text)::uuid;
    v_r := public.reconciliar_reserva_historica(
      v_res.id,
      'Encerramento administrativo de reserva histórica de homologação sem produto ou lote; pedido ' || v_res.numero || ' preservado.',
      v_chave,
      'E02.10.4: reserva ativa sem produto_id e sem lote_id, sem consumo e sem movimento físico.'
    );
    IF v_r->>'status' IS DISTINCT FROM 'reconciliada' THEN
      RAISE EXCEPTION 'reconciliacao_falhou_pedido_%: %', v_res.numero, v_r;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_audit FROM public.reconciliacao_reservas_historicas;
  IF v_audit <> 10 THEN RAISE EXCEPTION 'trilha_divergente: %', v_audit; END IF;

  SELECT count(*) INTO v_ativas FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
   WHERE p.numero BETWEEN 1013 AND 1022 AND r.status='ativa';
  IF v_ativas <> 0 THEN RAISE EXCEPTION 'reservas_ainda_ativas: %', v_ativas; END IF;

  SELECT count(*) INTO v_canceladas FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
   WHERE p.numero BETWEEN 1013 AND 1022 AND r.status='cancelada';
  IF v_canceladas <> 10 THEN RAISE EXCEPTION 'reservas_canceladas_divergentes: %', v_canceladas; END IF;

  IF (SELECT count(*) FROM public.reconciliacao_reservas_historicas
       WHERE responsavel <> v_admin OR btrim(motivo) = '' OR evidencia IS NULL
          OR status_anterior <> 'ativa' OR status_novo <> 'cancelada') <> 0 THEN
    RAISE EXCEPTION 'trilha_sem_motivo_ou_responsavel';
  END IF;

  -- Nenhum movimento físico, consumo ou alteração financeira.
  IF (SELECT count(*) FROM public.estoque_mov) <> v_antes.estoque_mov THEN RAISE EXCEPTION 'estoque_mov_alterado'; END IF;
  IF (SELECT count(*) FROM public.estoque_movimentacoes) <> v_antes.estoque_movimentacoes THEN RAISE EXCEPTION 'estoque_movimentacoes_alterado'; END IF;
  IF (SELECT count(*) FROM public.reserva_consumos) <> v_antes.consumos THEN RAISE EXCEPTION 'consumos_alterados'; END IF;

  SELECT md5(string_agg(p::text,'|' ORDER BY p.id)) INTO v_pedidos FROM public.pedidos p;
  SELECT md5(string_agg(concat_ws('~',i.id,i.pedido_id,i.produto_id,i.nome,i.preco_unitario,i.quantidade),'|' ORDER BY i.id)) INTO v_itens FROM public.pedido_itens i;
  SELECT md5(string_agg(e::text,'|' ORDER BY e.id)) INTO v_pagamentos FROM public.pedido_pagamento_eventos e;
  SELECT md5(string_agg(concat_ws('~',r.id,r.pedido_id,r.produto_id,r.lote_id,r.quantidade,r.created_at),'|' ORDER BY r.id)) INTO v_reservas FROM public.reservas_estoque r;
  SELECT md5(string_agg(c::text,'|' ORDER BY c.id)) INTO v_caixa FROM public.caixa_sessoes c;
  SELECT md5(string_agg(c::text,'|' ORDER BY c.id)) INTO v_contas FROM public.contas c;
  SELECT md5(string_agg(e::text,'|' ORDER BY e.id)) INTO v_conta_eventos FROM public.conta_pagamento_eventos e;

  IF v_pedidos IS DISTINCT FROM v_antes.pedidos THEN RAISE EXCEPTION 'pedidos_alterados'; END IF;
  IF v_itens IS DISTINCT FROM v_antes.itens THEN RAISE EXCEPTION 'itens_alterados'; END IF;
  IF v_pagamentos IS DISTINCT FROM v_antes.pagamentos THEN RAISE EXCEPTION 'pagamentos_alterados'; END IF;
  IF v_reservas IS DISTINCT FROM v_antes.reservas_sem_status THEN RAISE EXCEPTION 'identidade_das_reservas_alterada'; END IF;
  IF v_caixa IS DISTINCT FROM v_antes.caixa THEN RAISE EXCEPTION 'caixa_alterado'; END IF;
  IF v_contas IS DISTINCT FROM v_antes.contas THEN RAISE EXCEPTION 'contas_alteradas'; END IF;
  IF v_conta_eventos IS DISTINCT FROM v_antes.conta_eventos THEN RAISE EXCEPTION 'conta_eventos_alterados'; END IF;

  -- Idempotência da mesma chave.
  SELECT r.id INTO STRICT v_res FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
   WHERE p.numero=1013;
  v_r := public.reconciliar_reserva_historica(v_res.id, 'repeticao', md5('e02104:reconciliacao:' || v_res.id::text)::uuid, 'repeticao');
  IF v_r->>'status' IS DISTINCT FROM 'ja_reconciliada' THEN RAISE EXCEPTION 'idempotencia_falhou: %', v_r; END IF;

  -- Reserva com identidade física não pode ser encerrada por esta via.
  SELECT r.id INTO STRICT v_fisica FROM public.reservas_estoque r JOIN public.pedidos p ON p.id=r.pedido_id
   WHERE p.numero=1023 AND r.status='ativa';
  v_r := public.reconciliar_reserva_historica(v_fisica.id, 'teste', gen_random_uuid(), 'teste');
  IF v_r->>'status' IS DISTINCT FROM 'reserva_com_identidade_fisica' THEN RAISE EXCEPTION 'reserva_fisica_nao_bloqueada: %', v_r; END IF;

  -- Autorização: usuário fora de admin é recusado antes de qualquer escrita.
  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  v_r := public.reconciliar_reserva_historica(v_res.id, 'teste', gen_random_uuid(), 'teste');
  IF v_r->>'status' IS DISTINCT FROM 'permissao_negada' THEN RAISE EXCEPTION 'autorizacao_falhou: %', v_r; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  IF (SELECT count(*) FROM public.reconciliacao_reservas_historicas) <> 10 THEN
    RAISE EXCEPTION 'trilha_alterada_por_chamadas_recusadas';
  END IF;
END;
$$;

ROLLBACK;
\echo E02104_RECONCILIACAO_COM_ROLLBACK_OK
