\set ON_ERROR_STOP on

-- Se uma fixture divergir, mostrar o diagnóstico original no cluster de teste.
DO $$
DECLARE f text := pg_get_functiondef('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure);
BEGIN
  EXECUTE replace(f,
    $original$RETURN jsonb_build_object('status', 'erro_interno', 'sqlstate', SQLSTATE);$original$,
    $diagnostico$RAISE;$diagnostico$);
END;
$$;

INSERT INTO public.produtos(id,nome,preco,estoque) VALUES
 ('00000000-0000-0000-0000-000000000101','Coxinha',0.85,150),
 ('00000000-0000-0000-0000-000000000102','Refrigerante',15,3);
INSERT INTO public.lotes(produto_id,restante) VALUES ('00000000-0000-0000-0000-000000000101',150);
INSERT INTO public.sabores_estoque VALUES ('coxinha-frango','Coxinha','00000000-0000-0000-0000-000000000101');
INSERT INTO public.comercial_bebidas VALUES ('bebida-teste','Refrigerante',1500,'00000000-0000-0000-0000-000000000102');
INSERT INTO public.comercial_combos(chave,nome,categoria,composicao,quantidade_base,preco_base_centavos,disponivel)
VALUES ('ensaio-kit','Kit de ensaio','Variados','fixa',50,5290,true),
       ('e02-9-1-ensaio','Rascunho de ensaio','Variados','fixa',50,5290,true);
INSERT INTO public.comercial_combo_sabores VALUES ('ensaio-kit','coxinha-frango',50);
INSERT INTO public.comercial_combo_bebidas VALUES ('ensaio-kit','bebida-teste',1);
UPDATE public.reserva_proveniencia_config SET controlado = true WHERE id;

CREATE FUNCTION public.test_criar_kit(p_id uuid,p_qtd integer) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.criar_pedido_com_reserva(p_id,'pdv',
    '{"cliente_nome":"Balcão","telefone":"","tipo_entrega":"retirada","forma_pagamento":"dinheiro"}',
    jsonb_build_array(jsonb_build_object('kit_chave','ensaio-kit','quantidade',p_qtd)));
$$;
DO $$
DECLARE
  v_id uuid := '00000000-0000-0000-0000-000000000901';
  r jsonb;
BEGIN
  r := public.test_criar_kit(v_id,1);
  PERFORM public.test_assert(r->>'status'='estoque_desconhecido','contador legado da bebida sem lote: '||r::text);
  PERFORM public.test_assert(NOT EXISTS (SELECT 1 FROM public.pedidos WHERE id=v_id),'rollback da falta de componente');
  INSERT INTO public.lotes(produto_id,restante) VALUES ('00000000-0000-0000-0000-000000000102',3);
  r := public.test_criar_kit(v_id,2);
  PERFORM public.test_assert(r->>'status'='criado' AND (r->>'total')::numeric=105.80,'preço/quantidade do kit: '||r::text);
  PERFORM public.test_assert(
    (SELECT sum(quantidade) FROM public.reservas_estoque WHERE pedido_id=v_id)=102,'reserva os dois tipos');
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_item_componentes WHERE tipo_comercial='bebida' AND quantidade=2 AND nome_snapshot='Refrigerante')=1,
    'congela o nome, a quantidade e o tipo do componente');
  r := public.test_criar_kit(v_id,2);
  PERFORM public.test_assert(r->>'status'='ja_criado','replay da criação: '||r::text);
  r := public.test_criar_kit(v_id,1);
  PERFORM public.test_assert(r->>'status'='idempotencia_divergente','replay com outra quantidade: '||r::text);
  PERFORM public.test_assert(
    public.compor_kit_e02_9_2('e02-9-1-ensaio','pdv')->>'status'='kit_indisponivel','rascunho protegido');
  r := public.test_criar_kit('00000000-0000-0000-0000-000000000902',2);
  PERFORM public.test_assert(r->>'status'='estoque_insuficiente','pedido posterior ao primeiro saldo: '||r::text);
  UPDATE public.pedidos SET status='cancelado' WHERE id=v_id;
  r := public.liberar_pedido_atomico(v_id);
  PERFORM public.test_assert(r->>'status'='liberado','cancela sem consumir: '||r::text);
  r := public.liberar_pedido_atomico(v_id);
  PERFORM public.test_assert(r->>'status'='ja_liberado','replay da liberação: '||r::text);
  PERFORM public.test_assert((SELECT sum(estoque) FROM public.produtos)=153,'liberação não duplica saldo');
END;
$$;

DO $$
DECLARE
  v_id uuid := '00000000-0000-0000-0000-000000000906';
  v_acao uuid := '00000000-0000-0000-0000-000000000907';
  r jsonb;
BEGIN
  r := public.test_criar_kit(v_id,1);
  PERFORM public.test_assert(r->>'status'='criado','novo kit: '||r::text);
  UPDATE public.pedidos SET status='em_producao' WHERE id=v_id;
  PERFORM public.test_assert(
    public.conferir_bebidas_kit(v_id,v_acao)->>'status'='conferido','confere somente a bebida');
  PERFORM public.test_assert(
    public.conferir_bebidas_kit(v_id,v_acao)->>'status'='ja_conferido','replay sem duplicar baixa');
  UPDATE public.pedidos SET status='cancelado' WHERE id=v_id;
  r := public.liberar_pedido_atomico(v_id);
  PERFORM public.test_assert(r->>'status'='liberado','libera o restante do kit: '||r::text);
  PERFORM public.test_assert((SELECT sum(estoque) FROM public.produtos)=152,'uma bebida consumida não volta ao saldo');
  PERFORM public.test_assert((SELECT sum(restante) FROM public.lotes)=152,'uma bebida saiu do lote');
END;
$$;

INSERT INTO public.insumos(id,nome,estoque_atual) VALUES
 ('00000000-0000-0000-0000-000000000201','Caixa pequena',8),
 ('00000000-0000-0000-0000-000000000202','Saquinho grande',4);
INSERT INTO public.insumo_lotes(id,insumo_id,restante)
VALUES ('00000000-0000-0000-0000-000000000211','00000000-0000-0000-0000-000000000201',8),
       ('00000000-0000-0000-0000-000000000212','00000000-0000-0000-0000-000000000202',4);
INSERT INTO public.comercial_embalagens(insumo_id,tipo,capacidade) VALUES
 ('00000000-0000-0000-0000-000000000201','caixa_50',50),
 ('00000000-0000-0000-0000-000000000202','saquinho_grande',null);
INSERT INTO public.pedidos(id,status) VALUES ('00000000-0000-0000-0000-000000000903','em_producao');
DO $$
DECLARE
  v_pedido uuid := '00000000-0000-0000-0000-000000000903';
  v_op uuid := '00000000-0000-0000-0000-000000000904';
  v_corrige uuid := '00000000-0000-0000-0000-000000000905';
  v_dados jsonb := '{"00000000-0000-0000-0000-000000000201":2,"00000000-0000-0000-0000-000000000202":1}';
BEGIN
  BEGIN
    PERFORM public.registrar_embalagens_pedido(v_pedido,v_op,v_dados || '{"00000000-0000-0000-0000-000000000202":20}');
    RAISE EXCEPTION 'deveria falhar';
  EXCEPTION WHEN raise_exception THEN
    PERFORM public.test_assert(SQLERRM='saldo_embalagem_insuficiente','falha esperada: '||SQLERRM);
  END;
  PERFORM public.test_assert((SELECT sum(estoque_atual) FROM public.insumos)=12,'rollback da baixa integral');
  PERFORM public.registrar_embalagens_pedido(v_pedido,v_op,v_dados);
  PERFORM public.test_assert(
    public.registrar_embalagens_pedido(v_pedido,v_op,v_dados)->>'replay'='true','baixa idempotente');
  PERFORM public.test_assert((SELECT sum(estoque_atual) FROM public.insumos)=9,'itens realmente usados');
  UPDATE public.pedidos SET status='cancelado' WHERE id=v_pedido;
  PERFORM public.test_assert((SELECT sum(restante) FROM public.insumo_lotes)=9,'cancelar não devolve material utilizado');
  PERFORM public.registrar_embalagens_pedido(v_pedido,v_corrige,
    '{"00000000-0000-0000-0000-000000000201":1}',v_op,'Conferência física confirmou o retorno');
  PERFORM public.test_assert((SELECT sum(restante) FROM public.insumo_lotes)=11,'corrige os lotes originais');
  PERFORM public.test_assert(
    public.consultar_embalagens_pedido(v_pedido)->'uso'->>'id'=v_corrige::text,'consulta aponta para a revisão atual');
  PERFORM public.test_assert(
    NOT has_function_privilege('anon','public.registrar_embalagens_pedido(uuid,uuid,jsonb,uuid,text)','EXECUTE'),
    'sem grants anônimos');
END;
$$;

SELECT public.test_assert(
  public.criar_pedido_com_reserva('00000000-0000-0000-0000-000000000908','pdv',
    '{"cliente_nome":"Balcão","telefone":"","tipo_entrega":"retirada","forma_pagamento":"dinheiro"}',
    '[{"kit_chave":"ensaio-kit","quantidade":2},{"produto_id":"00000000-0000-0000-0000-000000000102","quantidade":1}]'
  )->>'status'='estoque_insuficiente',
  'agrega a mesma bebida vendida separadamente e como componente');

CREATE EXTENSION dblink;
DO $$
DECLARE
  v_con text := format('host=%s port=%s dbname=%s user=%s',
    inet_server_addr(),inet_server_port(),current_database(),current_user);
  v_sql text := 'WITH venda AS MATERIALIZED (SELECT public.test_criar_kit(%L,2) r)
    SELECT r->>''status'', pg_sleep(0.3)::text FROM venda';
  v_a text;
  v_b text;
BEGIN
  IF inet_server_addr() <> inet '127.0.0.1' OR current_database() <> 'ensaio0292' THEN
    RAISE EXCEPTION 'somente cluster descartável';
  END IF;
  PERFORM dblink_connect('e0292_a',v_con);
  PERFORM dblink_connect('e0292_b',v_con);
  PERFORM dblink_send_query('e0292_a',format(v_sql,'00000000-0000-0000-0000-000000000909'));
  PERFORM dblink_send_query('e0292_b',format(v_sql,'00000000-0000-0000-0000-000000000910'));
  SELECT status INTO v_a FROM dblink_get_result('e0292_a') AS t(status text, pausa text);
  SELECT status INTO v_b FROM dblink_get_result('e0292_b') AS t(status text, pausa text);
  PERFORM dblink_disconnect('e0292_a');
  PERFORM dblink_disconnect('e0292_b');
  PERFORM public.test_assert(
    (v_a='criado' AND v_b='estoque_insuficiente') OR (v_b='criado' AND v_a='estoque_insuficiente'),
    'duas sessões disputam o mesmo saldo: '||v_a||' / '||v_b);
END;
$$;

\echo E02_9_2_OK
