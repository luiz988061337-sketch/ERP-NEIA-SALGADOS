-- Executar após comprovar a restauração integral e aprovar a reconciliação.
-- Usar somente o contêiner descartável da E02.10.3. Dados de ensaio sofrem rollback.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_ator uuid;
  v_caixa uuid;
  v_produto uuid := gen_random_uuid();
  v_pedido uuid := gen_random_uuid();
  v_suprimento text := 'e02103:suprimento:' || gen_random_uuid();
  v_sangria text := 'e02103:sangria:' || gen_random_uuid();
  v_receber jsonb := '[{"meio":"dinheiro","valor_centavos":9500,"valor_entregue_centavos":10000,"confirmado":true}]';
  v_dados jsonb := '{"cliente_nome":"E02.10.3 ensaio","telefone":"","tipo_entrega":"retirada","forma_pagamento":"dinheiro","modo_recebimento":"agora","total":95.00}';
  v_itens jsonb;
  v_r jsonb;
BEGIN
  IF (inet_server_addr() IS NULL AND current_database() = 'postgres'
      AND current_setting('data_directory') = '/tmp/neia-e02103/data'
      AND current_setting('cron.launch_active_jobs', true) = 'off') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ensaio_exige_restauracao_integral_isolada';
  END IF;

  SELECT user_id INTO STRICT v_ator FROM public.user_roles
  WHERE role = 'admin' AND neia_operacao.tem_capacidade(user_id, 'receber_pagamento')
    AND neia_operacao.tem_capacidade(user_id, 'executar_financeiro')
  ORDER BY id LIMIT 1;
  SELECT id INTO STRICT v_caixa FROM public.caixa_sessoes WHERE status = 'aberta';
  PERFORM set_config('request.jwt.claim.sub', v_ator::text, true);

  INSERT INTO public.produtos(id,categoria_id,nome,preco,estoque,disponivel)
  SELECT v_produto, id, 'E02.10.3 produto de ensaio', 1.90, 50, true
  FROM public.categorias WHERE slug = 'mini-fritos';
  INSERT INTO public.lotes(produto_id,codigo,quantidade,restante,validade)
  VALUES(v_produto, 'E02103-CAIXA', 50, 50, current_date + 5);
  v_itens := jsonb_build_array(jsonb_build_object(
    'produto_id',v_produto,'nome','E02.10.3 produto de ensaio','quantidade',50,'preco',1.90));

  v_r := public.registrar_venda_pdv_atomica(v_pedido,v_dados,v_itens,v_receber,v_caixa);
  IF (v_r->>'status') IS DISTINCT FROM 'criado' THEN
    RAISE EXCEPTION 'recebimento_do_ensaio_recusado: %', v_r->>'status';
  END IF;
  PERFORM public.registrar_venda_pdv_atomica(v_pedido,v_dados,v_itens,v_receber,v_caixa);
  IF (SELECT count(*) FROM public.pedido_pagamento_eventos WHERE pedido_id = v_pedido) <> 1
     OR NOT EXISTS (
        SELECT 1 FROM public.pedido_pagamento_eventos
        WHERE pedido_id=v_pedido AND caixa_sessao_id=v_caixa AND valor_centavos=9500
          AND valor_entregue_centavos=10000 AND troco_centavos=500
          AND forma_pagamento_efetiva='dinheiro'
     ) THEN
    RAISE EXCEPTION 'troco_ou_ledger_em_dinheiro_divergente';
  END IF;

  v_r := public.registrar_movimento_caixa('suprimento',1000,v_suprimento);
  IF v_r->>'status' IS DISTINCT FROM 'registrado' THEN RAISE EXCEPTION 'suprimento_recusado: %',v_r->>'status'; END IF;
  v_r := public.registrar_movimento_caixa('sangria',2000,v_sangria);
  IF v_r->>'status' IS DISTINCT FROM 'registrado' THEN RAISE EXCEPTION 'sangria_recusada: %',v_r->>'status'; END IF;
  v_r := public.registrar_movimento_caixa('suprimento',1000,v_suprimento);
  IF v_r->>'status' IS DISTINCT FROM 'repetido' THEN RAISE EXCEPTION 'suprimento_duplicado'; END IF;
  v_r := public.registrar_movimento_caixa('sangria',2000,v_sangria);
  IF v_r->>'status' IS DISTINCT FROM 'repetido' THEN RAISE EXCEPTION 'sangria_duplicada'; END IF;

  IF (SELECT count(*) FROM public.conta_pagamento_eventos WHERE chave_idempotencia IN (v_suprimento,v_sangria)) <> 2
     OR (SELECT sum(CASE c.tipo WHEN 'receber' THEN e.valor_centavos ELSE -e.valor_centavos END)
         FROM public.conta_pagamento_eventos e JOIN public.contas c ON c.id=e.conta_id
         WHERE e.chave_idempotencia IN (v_suprimento,v_sangria) AND c.meio='dinheiro' AND c.status='paga') IS DISTINCT FROM -1000 THEN
    RAISE EXCEPTION 'eventos_internos_de_caixa_divergentes';
  END IF;
END;
$$;

ROLLBACK;
\echo E02103_TROCO_SUPRIMENTO_SANGRIA_COM_ROLLBACK_OK
