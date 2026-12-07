\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'neia_e02107_ensaio' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
    RAISE EXCEPTION 'somente a copia descartavel local';
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.exigir(ok boolean, mensagem text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FALHA: %', mensagem; END IF;
END;
$$;

DO $$
DECLARE
  adm uuid;
  r051 record;
  autorizado record;
  outro_res uuid;
  retorno jsonb;
  chave uuid := gen_random_uuid();
  total_antes bigint;
  mov_antes bigint;
BEGIN
  SELECT user_id INTO STRICT adm FROM public.user_roles WHERE role='admin';
  PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  BEGIN
    PERFORM public.pedidos_teste_ids();
    RAISE EXCEPTION 'usuário sem papel leu a lista de teste';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM pg_temp.exigir(NOT has_function_privilege('anon','public.pedidos_teste_ids()','EXECUTE'),'anon sem ACL');
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  PERFORM pg_temp.exigir(cardinality(public.pedidos_teste_ids()) = 15,'admin lê os 15 marcados');
  SELECT count(*) INTO total_antes FROM public.pedido_pagamento_eventos;
  SELECT count(*) INTO mov_antes FROM public.estoque_movimentacoes;
  SELECT * INTO STRICT autorizado FROM public.encerramentos_teste_autorizados;
  SELECT * INTO r051 FROM public.reconciliacao_reservas_autorizadas ORDER BY reserva_id LIMIT 1;
  retorno := public.reconciliar_reserva_historica(autorizado.reserva_id,'ensaio',gen_random_uuid(),'local');
  PERFORM pg_temp.exigir(retorno->>'status'='reserva_nao_autorizada','0151 só os dez UUIDs');
  retorno := public.reconciliar_reserva_historica(r051.reserva_id,'ensaio',chave,'local');
  PERFORM pg_temp.exigir(retorno->>'status'='reconciliada','0151 encerra o UUID autorizado: '||retorno::text);
  retorno := public.reconciliar_reserva_historica(r051.reserva_id,'ensaio',chave,'local');
  PERFORM pg_temp.exigir(retorno->>'status'='ja_reconciliada','0151 replay');

  UPDATE public.pedidos SET numero=1023 WHERE id=r051.pedido_id;
  retorno := public.encerrar_pedido_teste_reserva_sem_proveniencia(r051.pedido_id,'duplicado','local',gen_random_uuid());
  PERFORM pg_temp.exigir(retorno->>'status'='pedido_nao_autorizado','0153 não utiliza o número comercial');
  UPDATE public.encerramentos_teste_autorizados SET reserva_id=r051.reserva_id WHERE pedido_id=autorizado.pedido_id;
  retorno := public.encerrar_pedido_teste_reserva_sem_proveniencia(autorizado.pedido_id,'reserva divergente','local',gen_random_uuid());
  PERFORM pg_temp.exigir(retorno->>'status'='reserva_nao_autorizada','0153 exige o UUID exato da reserva');
  UPDATE public.encerramentos_teste_autorizados SET reserva_id=autorizado.reserva_id WHERE pedido_id=autorizado.pedido_id;

  chave := gen_random_uuid();
  retorno := public.encerrar_pedido_teste_reserva_sem_proveniencia(autorizado.pedido_id,'ensaio 85 centavos','local',chave);
  PERFORM pg_temp.exigir(retorno->>'status'='encerrado','0153 encerra o par autorizado: '||retorno::text);
  retorno := public.encerrar_pedido_teste_reserva_sem_proveniencia(autorizado.pedido_id,'ensaio 85 centavos','local',chave);
  PERFORM pg_temp.exigir(retorno->>'status'='ja_encerrado','0153 replay');
  PERFORM pg_temp.exigir((SELECT count(*) FROM public.pedido_pagamento_eventos)=total_antes+1,'um único estorno');
  PERFORM pg_temp.exigir((SELECT count(*) FROM public.estoque_movimentacoes)=mov_antes,'movimentações originais intactas');
END;
$$;

DO $$
DECLARE
  adm uuid;
  p record;
  pedido uuid := gen_random_uuid();
  lote uuid;
  retorno jsonb;
  item jsonb;
  pedido_parcial uuid := gen_random_uuid();
  lote_qtd integer := 175;
  preco numeric;
  dados jsonb := '{"cliente_nome":"Ensaio local","telefone":"","tipo_entrega":"retirada","forma_pagamento":"pix","modo_recebimento":"retirada"}';
BEGIN
  SELECT user_id INTO STRICT adm FROM public.user_roles WHERE role='admin';
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  SELECT c.* INTO STRICT p FROM public.produtos_comerciais_canal('pdv') c WHERE c.sabor_chave='coxinha-frango';
  PERFORM pg_temp.exigir(p.fisico IS NULL AND p.disponivel IS NULL,'saldo legado sem lote permanece desconhecido');
  PERFORM pg_temp.exigir(NOT has_table_privilege('authenticated','public.pedidos','INSERT'),'criação direta de pedido bloqueada');
  PERFORM pg_temp.exigir(NOT has_table_privilege('authenticated','public.pedido_itens','INSERT'),'item direto bloqueado');

  INSERT INTO public.reserva_proveniencia_config(id,controlado) VALUES(true,true)
    ON CONFLICT(id) DO UPDATE SET controlado=true;
  item := jsonb_build_object('produto_id',p.produto_id,'quantidade',50,'modalidade','sabor-50');
  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,jsonb_build_array(item));
  PERFORM pg_temp.exigir(retorno->>'status'='produto_indisponivel','legado configurado, sem disponibilidade e sem lote: '||retorno::text);
  BEGIN
    UPDATE public.comercial_produto_config SET disponivel_pdv=true WHERE produto_id=p.produto_id;
    RAISE EXCEPTION 'ativação sem inventário aceita';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'ativacao_exige_estoque_fisico' THEN RAISE; END IF;
  END;

  INSERT INTO public.lotes(produto_id,codigo,quantidade,restante,produzido_em,validade)
  VALUES(p.produto_id,'ENSAIO-E02107',lote_qtd,lote_qtd,current_date,current_date+1) RETURNING id INTO lote;
  UPDATE public.produtos SET estoque=lote_qtd, disponivel=true WHERE id=p.produto_id;
  UPDATE public.comercial_produto_config SET disponivel_pdv=true,disponivel_cardapio=true WHERE produto_id=p.produto_id;
  preco := p.preco_sabor_50_centavos::numeric/5000;

  UPDATE public.lotes SET validade=current_date-1 WHERE id=lote;
  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,jsonb_build_array(item));
  PERFORM pg_temp.exigir(retorno->>'status'='estoque_insuficiente','lote vencido bloqueado');
  UPDATE public.lotes SET validade=current_date+1, restante=0 WHERE id=lote;
  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,jsonb_build_array(item));
  PERFORM pg_temp.exigir(retorno->>'status'='estoque_insuficiente','estoque confirmado zero bloqueado');
  UPDATE public.lotes SET restante=lote_qtd WHERE id=lote;

  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,
    jsonb_build_array(item || jsonb_build_object('preco',0.01)));
  PERFORM pg_temp.exigir(retorno->>'status'='preco_comercial_divergente','preço de cliente recusado: '||retorno::text);
  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,jsonb_build_array(item,
    jsonb_build_object('produto_id',p.produto_id,'quantidade',lote_qtd-49,'modalidade','congelado')));
  PERFORM pg_temp.exigir(retorno->>'status'='estoque_insuficiente','demanda acumulada de modalidades');

  retorno := public.registrar_venda_pdv_atomica(pedido,dados,jsonb_build_array(item || jsonb_build_object('preco',preco)),
    '[]',NULL);
  PERFORM pg_temp.exigir(retorno->>'status'='criado' AND (retorno->>'total_centavos')::integer=p.preco_sabor_50_centavos,
    'venda real pelo contrato 0145 da cópia: '||retorno::text);
  PERFORM pg_temp.exigir(cardinality(public.pedidos_teste_ids())=15 AND NOT (pedido=ANY(public.pedidos_teste_ids())),
    'pedido válido e testes convivem sem contaminar a lista');
  PERFORM pg_temp.exigir((SELECT quantidade FROM public.reservas_estoque WHERE pedido_id=pedido)=50,'reserva persistida');
  retorno := public.criar_pedido_com_reserva(gen_random_uuid(),'pdv',dados,jsonb_build_array(
    jsonb_build_object('produto_id',p.produto_id,'quantidade',lote_qtd-49,'modalidade','congelado')));
  PERFORM pg_temp.exigir(retorno->>'status'='estoque_insuficiente','segunda venda respeita a reserva ativa');
  retorno := public.registrar_venda_pdv_atomica(pedido_parcial,dados,
    jsonb_build_array(item || jsonb_build_object('preco',preco)),
    '[{"meio":"pix","valor_centavos":100,"confirmado":true},{"meio":"credito","valor_centavos":200,"confirmado":true}]', NULL);
  PERFORM pg_temp.exigir(retorno->>'status'='criado' AND (retorno->>'valor_recebido_centavos')::integer=300
    AND (retorno->>'saldo_centavos')::integer = p.preco_sabor_50_centavos - 300, 'adiantamento Pix e crédito: '||retorno::text);
  PERFORM pg_temp.exigir((SELECT count(*) FROM public.pedido_pagamento_eventos WHERE pedido_id=pedido_parcial)=2,
    'duas formas efetivas no ledger');
  retorno := public.cancelar_pedido_atomico(pedido,'rollback de validação local');
  PERFORM pg_temp.exigir(retorno->>'status'='cancelado','cancelamento de venda sem recebimento: '||retorno::text);
  PERFORM pg_temp.exigir((SELECT disponivel FROM public.saldo_fisico_comercial(p.produto_id))=lote_qtd-50,
    'libera somente a quantidade da venda cancelada');
  PERFORM pg_temp.exigir(md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure))=
    '811ecf6606108cbea0c7c42e5da36fff','hash financeiro da 0145 preservado');
END;
$$;

DO $$
DECLARE
  adm uuid;
  c record;
  produto uuid;
  pedido uuid := gen_random_uuid();
  item jsonb;
  retorno jsonb;
  dados jsonb := '{"cliente_nome":"Ensaio checkout","telefone":"15000000000","tipo_entrega":"retirada","forma_pagamento":"pix"}';
BEGIN
  SELECT user_id INTO STRICT adm FROM public.user_roles WHERE role='admin';
  PERFORM set_config('request.jwt.claim.sub',adm::text,true);
  SELECT * INTO STRICT c FROM public.comercial_combos WHERE chave='e02-5-fritos-01';
  FOR produto IN
    SELECT v.produto_id FROM public.comercial_combo_sabores cs
    JOIN public.sabores_estoque_vinculos v ON v.chave=cs.sabor_chave AND v.ativo
    WHERE cs.combo_chave=c.chave
  LOOP
    IF NOT EXISTS (SELECT FROM public.lotes WHERE produto_id=produto) THEN
      INSERT INTO public.lotes(produto_id,codigo,quantidade,restante,produzido_em,validade)
      VALUES(produto,'ENSAIO-COMBO-E02107',100,100,current_date,current_date+1);
      UPDATE public.produtos SET estoque=100,disponivel=true WHERE id=produto;
      UPDATE public.comercial_produto_config SET disponivel_pdv=true,disponivel_cardapio=true WHERE produto_id=produto;
    END IF;
  END LOOP;
  UPDATE public.comercial_combos SET disponivel=true,disponivel_pdv=true,disponivel_cardapio=true WHERE chave=c.chave;
  item := jsonb_build_object('kit_chave',c.chave,'quantidade',1,'preco',
    (c.preco_base_centavos-coalesce(c.desconto_centavos,0))::numeric/100);
  retorno := public.criar_pedido_com_reserva(pedido,'checkout',dados,jsonb_build_array(item));
  PERFORM pg_temp.exigir(retorno->>'status'='criado','checkout de combo fixo com estoque confirmado: '||retorno::text);
  PERFORM pg_temp.exigir((SELECT sum(quantidade) FROM public.reservas_estoque WHERE pedido_id=pedido)=c.quantidade_base,
    'componentes e quantidade do combo vêm do cadastro canônico');
  PERFORM pg_temp.exigir((SELECT count(*) FROM public.comercial_combos cb
    WHERE NOT disponivel AND EXISTS (SELECT FROM public.comercial_combo_bebidas b WHERE b.combo_chave=cb.chave))=7,
    'sete kits preservados e inativos');
END;
$$;

ROLLBACK;
\echo E02107_UUID_ACL_COMERCIAL_ROLLBACK_OK
