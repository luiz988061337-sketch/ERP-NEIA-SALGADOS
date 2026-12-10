-- Executar somente na restauração PostgreSQL descartável após a 0163.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_setting('data_directory') <> '/tmp/neia-e02103/data' OR inet_server_addr() IS NOT NULL
    OR current_setting('cron.launch_active_jobs') <> 'off' THEN RAISE EXCEPTION 'copia isolada exigida'; END IF;
END $$;
INSERT INTO auth.users(id,email) VALUES
 ('00000000-0000-4000-8000-000000001631','admin-0163@local.test'),
 ('00000000-0000-4000-8000-000000001632','sem-papel-0163@local.test');
INSERT INTO public.user_roles(user_id,role)
 VALUES ('00000000-0000-4000-8000-000000001631','admin');
INSERT INTO public.categorias(id,nome,slug,ordem)
 VALUES ('00000000-0000-4000-8000-000000001633','Teste 0163','teste-0163',1);
INSERT INTO public.produtos(id,categoria_id,nome,preco,estoque)
 VALUES ('00000000-0000-4000-8000-000000001634','00000000-0000-4000-8000-000000001633','Teste 0163',8,0);
INSERT INTO public.insumos(id,nome,unidade_base,estoque_atual)
 VALUES ('00000000-0000-4000-8000-000000001635','Teste 0163','g',100);
INSERT INTO public.insumo_lotes(id,insumo_id,quantidade,restante,custo_unitario,custo_status,validade)
 VALUES ('00000000-0000-4000-8000-000000001636','00000000-0000-4000-8000-000000001635',100,100,1.5,'confirmado',CURRENT_DATE+7);

INSERT INTO public.sabores_estoque(chave,categoria,nome,ordem,produto_id)
 VALUES ('teste-operacao-0163','fritos','Teste 0163',30163,'00000000-0000-4000-8000-000000001634');
INSERT INTO public.fichas_tecnicas(produto_id,rendimento,status_rendimento,origem_consumo)
 VALUES ('00000000-0000-4000-8000-000000001634',1,'confirmado','por_fabricacao');
INSERT INTO public.ficha_itens(ficha_id,insumo_id,quantidade,unidade)
 SELECT id,'00000000-0000-4000-8000-000000001635',1,'g' FROM public.fichas_tecnicas
 WHERE produto_id='00000000-0000-4000-8000-000000001634';
INSERT INTO public.fornecedores(id,nome) VALUES ('00000000-0000-4000-8000-000000001640','Fornecedor Teste 0163');
INSERT INTO public.compras(id,fornecedor_id,status)
 VALUES ('00000000-0000-4000-8000-000000001641','00000000-0000-4000-8000-000000001640','enviada');
INSERT INTO public.compra_itens(id,compra_id,insumo_id,quantidade,unidade,custo_unitario)
 VALUES ('00000000-0000-4000-8000-000000001642','00000000-0000-4000-8000-000000001641','00000000-0000-4000-8000-000000001635',100,'g',1);

CREATE FUNCTION pg_temp.recusa_historico() RETURNS trigger AS $$
BEGIN
 IF NEW.motivo = 'induzir rollback' THEN RAISE EXCEPTION 'falha_historico_teste'; END IF;
 RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER prova_rollback BEFORE INSERT ON public.preco_historico
 FOR EACH ROW EXECUTE FUNCTION pg_temp.recusa_historico();

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000001631',true);
DO $$
DECLARE
 v_produto uuid := '00000000-0000-4000-8000-000000001634';
 v_recebido jsonb;
 v_dados jsonb := '{"p_insumo_id":"00000000-0000-4000-8000-000000001635","p_quantidade":10,"p_referencia":"teste"}';
 v_chave uuid := '00000000-0000-4000-8000-000000001637';
BEGIN
 UPDATE public.precificacao_config SET taxa_pix_pct = 1 WHERE id;
 IF NOT FOUND THEN RAISE EXCEPTION 'configuracao indisponivel'; END IF;
 PERFORM public.aplicar_preco_com_historico(v_produto,8,10,'teste');
 IF (SELECT preco FROM public.produtos WHERE id=v_produto) <> 10 OR NOT EXISTS (
   SELECT 1 FROM public.preco_historico WHERE produto_id=v_produto AND usuario=auth.uid() AND preco_antigo=8 AND preco_novo=10
 ) THEN RAISE EXCEPTION 'preco e historico divergentes'; END IF;
 BEGIN
   PERFORM public.aplicar_preco_com_historico(v_produto,10,11,'induzir rollback');
   RAISE EXCEPTION 'falha esperada nao ocorreu';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'falha_historico_teste' THEN RAISE; END IF;
 END;
 BEGIN
   PERFORM public.aplicar_preco_com_historico(v_produto,8,12,'preco desatualizado');
   RAISE EXCEPTION 'preco desatualizado aceito';
 EXCEPTION WHEN serialization_failure THEN NULL;
 END;
 IF (SELECT preco FROM public.produtos WHERE id=v_produto) <> 10 THEN RAISE EXCEPTION 'rollback nao preservou preco'; END IF;

 v_recebido := public.operacao_estoque_recuperavel('perda',v_chave,v_dados);
 IF v_recebido IS DISTINCT FROM public.operacao_estoque_recuperavel('perda',v_chave,NULL)
    OR v_recebido IS DISTINCT FROM public.operacao_estoque_recuperavel('perda',v_chave,v_dados) THEN
   RAISE EXCEPTION 'recibo alterado na consulta ou no reenvio';
 END IF;
 BEGIN
   PERFORM public.operacao_estoque_recuperavel('perda',v_chave,v_dados || '{"p_quantidade":11}'::jsonb);
   RAISE EXCEPTION 'reutilizacao divergente aceita';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 PERFORM public.operacao_estoque_recuperavel('perda','00000000-0000-4000-8000-000000001638',v_dados);
 IF (SELECT estoque_atual FROM public.insumos WHERE id=(v_dados->>'p_insumo_id')::uuid) <> 80 THEN
   RAISE EXCEPTION 'operacao repetida ou nova incorreta';
 END IF;
END $$;

DO $$
DECLARE
 v_compra uuid := '00000000-0000-4000-8000-000000001643';
 v_fab uuid := '00000000-0000-4000-8000-000000001644';
 v_compra_dados jsonb := jsonb_build_object(
  'p_item_id','00000000-0000-4000-8000-000000001642','p_qtd',100,'p_unidade','g',
  'p_validade',CURRENT_DATE+10,'p_desconto',0,'p_despesas',0,'p_custo_confirmado',true);
 v_fab_dados jsonb := jsonb_build_object(
  'p_lancamento',jsonb_build_array(jsonb_build_object('sabor','teste-operacao-0163','quantidade',3)),
  'p_fabricacao',CURRENT_DATE,'p_validade',CURRENT_DATE+7,'p_codigo_base','OP0163',
  'p_fingerprint','teste-fabricacao-0163','p_custo_operacional',0,'p_custo_operacional_confirmado',true);
 v_original jsonb;
BEGIN
 v_original := public.operacao_estoque_recuperavel('recebimento',v_compra,v_compra_dados);
 IF v_original->>'status' <> 'recebido'
    OR v_original IS DISTINCT FROM public.operacao_estoque_recuperavel('recebimento',v_compra,NULL)
    OR v_original IS DISTINCT FROM public.operacao_estoque_recuperavel('recebimento',v_compra,v_compra_dados)
 THEN RAISE EXCEPTION 'recibo de recebimento divergente'; END IF;

 v_original := public.operacao_estoque_recuperavel('fabricacao',v_fab,v_fab_dados);
 IF v_original->>'status' <> 'registrado'
    OR v_original IS DISTINCT FROM public.operacao_estoque_recuperavel('fabricacao',v_fab,NULL)
    OR v_original IS DISTINCT FROM public.operacao_estoque_recuperavel('fabricacao',v_fab,v_fab_dados)
 THEN RAISE EXCEPTION 'recibo de fabricacao divergente'; END IF;
 IF (SELECT estoque_atual FROM public.insumos WHERE id='00000000-0000-4000-8000-000000001635') <> 177
 THEN RAISE EXCEPTION 'saldo divergente apos reenvios'; END IF;
END $$;


SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000001632',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.precificacao_config) OR EXISTS(SELECT 1 FROM public.preco_historico) THEN
   RAISE EXCEPTION 'usuario sem papel leu precificacao';
 END IF;
 BEGIN
  PERFORM public.aplicar_preco_com_historico('00000000-0000-4000-8000-000000001634',10,11,'sem papel');
  RAISE EXCEPTION 'alteracao nao autorizada aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.operacao_estoque_recuperavel('perda','00000000-0000-4000-8000-000000001637',NULL);
  RAISE EXCEPTION 'leitura nao autorizada aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
ROLLBACK;
SELECT 'E021243_0163_PRECO_ATOMICO_RECIBOS_E_RLS_OK';
