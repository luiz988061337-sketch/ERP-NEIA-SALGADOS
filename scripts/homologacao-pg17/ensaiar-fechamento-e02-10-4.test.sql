-- E02.10.4 - ensaio de fechamento de caixa sobre a cópia restaurada integral.
-- Executar somente no contêiner descartável da E02.10.3. Tudo sofre ROLLBACK.
-- A fórmula replica a fonte canônica: saldo inicial + entradas de dinheiro da
-- sessão (ledger de pedidos + movimentos internos) - saídas de dinheiro.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_ator uuid;
  v_caixa uuid;
  v_saldo_inicial numeric;
  v_observacao_original text;
  v_produto uuid := gen_random_uuid();
  v_pedido uuid := gen_random_uuid();
  v_suprimento text := 'e02104:fechamento:suprimento:' || gen_random_uuid();
  v_sangria text := 'e02104:fechamento:sangria:' || gen_random_uuid();
  v_receber jsonb := '[{"meio":"dinheiro","valor_centavos":9500,"valor_entregue_centavos":10000,"confirmado":true}]';
  v_dados jsonb := '{"cliente_nome":"E02.10.4 fechamento","telefone":"","tipo_entrega":"retirada","forma_pagamento":"dinheiro","modo_recebimento":"agora","total":95.00}';
  v_itens jsonb;
  v_r jsonb;
  v_esperado bigint;
  v_antes bigint;
  v_informado numeric;
  v_dif numeric;
  v_linhas integer;
  v_obs text;
BEGIN
  IF current_setting('data_directory') <> '/tmp/neia-e02103/data'
     OR current_setting('cron.launch_active_jobs', true) <> 'off' THEN
    RAISE EXCEPTION 'ensaio_exige_copia_restaurada_isolada';
  END IF;

  SELECT user_id INTO STRICT v_ator FROM public.user_roles
   WHERE role = 'admin' AND neia_operacao.tem_capacidade(user_id, 'receber_pagamento')
     AND neia_operacao.tem_capacidade(user_id, 'executar_financeiro')
   ORDER BY user_id LIMIT 1;
  SELECT id, saldo_inicial, coalesce(observacao,'')
    INTO STRICT v_caixa, v_saldo_inicial, v_observacao_original
    FROM public.caixa_sessoes WHERE status = 'aberta' ORDER BY aberta_em LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', v_ator::text, true);

  -- Saldo esperado antes do ensaio, pela mesma regra da aplicação.
  SELECT round(v_saldo_inicial * 100)::bigint
       + coalesce((SELECT sum(e.valor_centavos) FROM public.pedido_pagamento_eventos e
                    WHERE e.caixa_sessao_id = v_caixa
                      AND coalesce(e.forma_pagamento_efetiva,'') = 'dinheiro'
                      AND e.created_at >= (SELECT aberta_em FROM public.caixa_sessoes WHERE id=v_caixa)), 0)
       + coalesce((SELECT sum(CASE c.tipo WHEN 'receber' THEN e.valor_centavos ELSE -e.valor_centavos END)
                     FROM public.conta_pagamento_eventos e JOIN public.contas c ON c.id=e.conta_id
                    WHERE c.meio='dinheiro' AND c.tipo IN ('receber','pagar')
                      AND e.created_at >= (SELECT aberta_em FROM public.caixa_sessoes WHERE id=v_caixa)), 0)
    INTO v_antes;

  INSERT INTO public.produtos(id,categoria_id,nome,preco,estoque,disponivel)
  SELECT v_produto, id, 'E02.10.4 produto de fechamento', 1.90, 50, true
    FROM public.categorias WHERE slug = 'mini-fritos';
  INSERT INTO public.lotes(produto_id,codigo,quantidade,restante,validade)
  VALUES(v_produto, 'E02104-FECHAMENTO', 50, 50, current_date + 5);
  v_itens := jsonb_build_array(jsonb_build_object(
    'produto_id',v_produto,'nome','E02.10.4 produto de fechamento','quantidade',50,'preco',1.90));

  v_r := public.registrar_venda_pdv_atomica(v_pedido,v_dados,v_itens,v_receber,v_caixa);
  IF v_r->>'status' IS DISTINCT FROM 'criado' THEN
    RAISE EXCEPTION 'venda_do_ensaio_recusada: %', v_r->>'status';
  END IF;
  v_r := public.registrar_movimento_caixa('suprimento',1000,v_suprimento);
  IF v_r->>'status' IS DISTINCT FROM 'registrado' THEN RAISE EXCEPTION 'suprimento_recusado'; END IF;
  v_r := public.registrar_movimento_caixa('sangria',2000,v_sangria);
  IF v_r->>'status' IS DISTINCT FROM 'registrado' THEN RAISE EXCEPTION 'sangria_recusada'; END IF;

  SELECT round(v_saldo_inicial * 100)::bigint
       + coalesce((SELECT sum(e.valor_centavos) FROM public.pedido_pagamento_eventos e
                    WHERE e.caixa_sessao_id = v_caixa
                      AND coalesce(e.forma_pagamento_efetiva,'') = 'dinheiro'
                      AND e.created_at >= (SELECT aberta_em FROM public.caixa_sessoes WHERE id=v_caixa)), 0)
       + coalesce((SELECT sum(CASE c.tipo WHEN 'receber' THEN e.valor_centavos ELSE -e.valor_centavos END)
                     FROM public.conta_pagamento_eventos e JOIN public.contas c ON c.id=e.conta_id
                    WHERE c.meio='dinheiro' AND c.tipo IN ('receber','pagar')
                      AND e.created_at >= (SELECT aberta_em FROM public.caixa_sessoes WHERE id=v_caixa)), 0)
    INTO v_esperado;

  IF v_esperado - v_antes <> 8500 THEN
    RAISE EXCEPTION 'delta_do_ensaio_divergente: %', v_esperado - v_antes;
  END IF;

  -- Fechamento exato: informado = esperado.
  v_informado := v_esperado::numeric / 100;
  UPDATE public.caixa_sessoes
     SET status='fechada', fechada_em=now(), saldo_informado=v_informado,
         diferenca=0
   WHERE id=v_caixa AND status='aberta';
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  IF v_linhas <> 1 THEN RAISE EXCEPTION 'fechamento_exato_nao_afetou_uma_sessao'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.caixa_sessoes
                  WHERE id=v_caixa AND status='fechada' AND diferenca=0
                    AND saldo_informado=v_informado) THEN
    RAISE EXCEPTION 'fechamento_exato_divergente';
  END IF;

  -- Reabre apenas dentro do ensaio para testar a diferença justificada.
  UPDATE public.caixa_sessoes
     SET status='aberta', fechada_em=NULL, saldo_informado=NULL, diferenca=NULL,
         observacao=v_observacao_original
   WHERE id=v_caixa;

  v_informado := (v_esperado - 500)::numeric / 100;
  v_dif := -5.00;
  v_obs := coalesce(nullif(v_observacao_original,''),'') || E'\n[Fechamento E02.10.4] Falta de R$ 5,00: diferença justificada no ensaio.';
  UPDATE public.caixa_sessoes
     SET status='fechada', fechada_em=now(), saldo_informado=v_informado,
         diferenca=v_dif, observacao=v_obs
   WHERE id=v_caixa AND status='aberta';
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  IF v_linhas <> 1 THEN RAISE EXCEPTION 'fechamento_com_diferenca_nao_afetou_uma_sessao'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.caixa_sessoes
                  WHERE id=v_caixa AND status='fechada' AND diferenca=-5.00
                    AND observacao LIKE '%Falta de R$ 5,00%') THEN
    RAISE EXCEPTION 'fechamento_com_diferenca_sem_justificativa';
  END IF;

  -- O fechamento não altera o ledger nem inventa receita.
  IF (SELECT count(*) FROM public.pedido_pagamento_eventos WHERE pedido_id=v_pedido) <> 1 THEN
    RAISE EXCEPTION 'ledger_do_pedido_alterado_no_fechamento';
  END IF;
  IF (SELECT count(*) FROM public.conta_pagamento_eventos
       WHERE chave_idempotencia IN (v_suprimento,v_sangria)) <> 2 THEN
    RAISE EXCEPTION 'ledger_interno_alterado_no_fechamento';
  END IF;
END;
$$;

ROLLBACK;
\echo E02104_FECHAMENTO_COM_ROLLBACK_OK
