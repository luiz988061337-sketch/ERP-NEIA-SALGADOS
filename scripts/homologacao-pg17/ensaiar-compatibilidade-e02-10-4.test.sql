-- E02.10.4 - compatibilidade entre a aplicação anterior e o schema aditivo.
-- Executar somente no clone isolado derivado da restauração integral.
-- Tudo roda em uma transação e termina com ROLLBACK.
--
-- Prova que a versão anterior continua encontrando as mesmas colunas e RPCs e
-- que o caminho legado de criação de pedido (sem kit) preserva quantidade,
-- preço e ledger, sem multiplicação por unidades de kit.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_admin uuid;
  v_prod uuid := gen_random_uuid();
  v_ped uuid := gen_random_uuid();
  v_r jsonb;
  v_res record;
  v_item record;
  v_faltando text;
  v_colunas text[] := ARRAY[
    'pedidos.id','pedidos.user_id','pedidos.cliente_nome','pedidos.telefone',
    'pedidos.endereco','pedidos.bairro','pedidos.cidade','pedidos.cep',
    'pedidos.tipo_entrega','pedidos.forma_pagamento','pedidos.pagamento_modalidade',
    'pedidos.pagamento_status','pedidos.pagamento_em','pedidos.subtotal',
    'pedidos.taxa_entrega','pedidos.desconto','pedidos.total','pedidos.cupom',
    'pedidos.distancia_km','pedidos.valor_por_km_aplicado','pedidos.entrega_snapshot',
    'pedidos.entrega_ajuste','pedidos.status','pedidos.numero','pedidos.created_at',
    'pedido_itens.id','pedido_itens.pedido_id','pedido_itens.produto_id',
    'pedido_itens.nome','pedido_itens.preco_unitario','pedido_itens.quantidade',
    'pedido_pagamento_eventos.id','pedido_pagamento_eventos.pedido_id',
    'pedido_pagamento_eventos.tipo','pedido_pagamento_eventos.valor_centavos',
    'pedido_pagamento_eventos.forma_pagamento','pedido_pagamento_eventos.forma_pagamento_efetiva',
    'pedido_pagamento_eventos.valor_entregue_centavos','pedido_pagamento_eventos.troco_centavos',
    'pedido_pagamento_eventos.caixa_sessao_id','pedido_pagamento_eventos.created_at',
    'caixa_sessoes.id','caixa_sessoes.aberta_em','caixa_sessoes.fechada_em',
    'caixa_sessoes.saldo_inicial','caixa_sessoes.saldo_informado','caixa_sessoes.diferenca',
    'caixa_sessoes.responsavel','caixa_sessoes.status','caixa_sessoes.observacao',
    'contas.id','contas.tipo','contas.descricao','contas.categoria','contas.fornecedor',
    'contas.valor','contas.meio','contas.vencimento','contas.pago_em','contas.status',
    'contas.pedido_id','contas.parcela_atual','contas.parcela_total','contas.recorrente',
    'contas.created_by','contas.created_at','contas.updated_at','contas.centro_custo',
    'conta_pagamento_eventos.id','conta_pagamento_eventos.conta_id',
    'conta_pagamento_eventos.tipo','conta_pagamento_eventos.valor_centavos',
    'conta_pagamento_eventos.chave_idempotencia','conta_pagamento_eventos.pagamento_id',
    'conta_pagamento_eventos.motivo','conta_pagamento_eventos.actor',
    'conta_pagamento_eventos.created_at',
    'reservas_estoque.id','reservas_estoque.pedido_id','reservas_estoque.produto_id',
    'reservas_estoque.lote_id','reservas_estoque.quantidade','reservas_estoque.status',
    'reservas_estoque.created_at',
    'estoque_movimentacoes.id','estoque_movimentacoes.produto_id','estoque_movimentacoes.lote_id',
    'estoque_movimentacoes.tipo','estoque_movimentacoes.quantidade',
    'estoque_movimentacoes.saldo_anterior','estoque_movimentacoes.saldo_posterior',
    'estoque_movimentacoes.referencia_id','estoque_movimentacoes.referencia_tipo',
    'estoque_movimentacoes.usuario_id','estoque_movimentacoes.observacao',
    'estoque_movimentacoes.created_at'
  ];
BEGIN
  IF current_setting('data_directory') <> '/tmp/neia-e02103/data'
     OR current_setting('cron.launch_active_jobs', true) <> 'off' THEN
    RAISE EXCEPTION 'ensaio_exige_copia_restaurada_isolada';
  END IF;

  -- 1. Todas as colunas consumidas pela aplicação anterior continuam existindo.
  SELECT string_agg(c, ', ') INTO v_faltando
    FROM unnest(v_colunas) c
   WHERE NOT EXISTS (
     SELECT 1 FROM information_schema.columns ic
      WHERE ic.table_schema = 'public'
        AND ic.table_name = split_part(c, '.', 1)
        AND ic.column_name = split_part(c, '.', 2)
   );
  IF v_faltando IS NOT NULL THEN
    RAISE EXCEPTION 'coluna_da_aplicacao_anterior_ausente: %', v_faltando;
  END IF;

  -- 2. As únicas colunas novas em tabelas pré-existentes são opcionais.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND (table_name, column_name) IN (
         ('pedido_item_componentes','nome_snapshot'),
         ('pedido_item_componentes','tipo_comercial'),
         ('pedido_itens','kit_chave'),
         ('pedido_itens','kit_unidades_por_combo')
       )
       AND is_nullable <> 'YES'
  ) THEN
    RAISE EXCEPTION 'coluna_aditiva_em_tabela_existente_exige_valor';
  END IF;

  -- 3. Assinaturas das RPCs da aplicação anterior permanecem as mesmas.
  IF to_regprocedure('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)') IS NULL
     OR to_regprocedure('public.liberar_pedido_atomico(uuid)') IS NULL
     OR to_regprocedure('public.reservar_pedido_atomico(uuid)') IS NULL THEN
    RAISE EXCEPTION 'assinatura_de_rpc_da_aplicacao_anterior_ausente';
  END IF;
  IF (SELECT md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure)))
     <> '811ecf6606108cbea0c7c42e5da36fff' THEN
    RAISE EXCEPTION 'rpc_financeira_0145_alterada';
  END IF;

  -- 4. Caminho legado: pedido sem kit, produto unitário, dois itens.
  SELECT user_id INTO STRICT v_admin FROM public.user_roles
   WHERE role = 'admin' ORDER BY user_id LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  INSERT INTO public.produtos(id,categoria_id,nome,preco,estoque,disponivel,tipo_venda)
  SELECT v_prod, id, 'E02.10.4 compatibilidade', 1.90, 10, true, 'unidade'
    FROM public.categorias WHERE slug = 'mini-fritos';
  INSERT INTO public.lotes(produto_id,codigo,quantidade,restante,validade)
  VALUES (v_prod, 'E02104-COMPAT', 10, 10, current_date + 5);

  v_r := public.criar_pedido_com_reserva(
    v_ped,
    'pdv',
    '{"cliente_nome":"E02.10.4 compatibilidade","telefone":"","tipo_entrega":"retirada","forma_pagamento":"dinheiro","pagamento_imediato":true}'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'produto_id', v_prod, 'nome', 'E02.10.4 compatibilidade',
      'quantidade', 2, 'preco', 1.90))
  );
  IF v_r->>'status' IS DISTINCT FROM 'criado' THEN
    RAISE EXCEPTION 'caminho_legado_de_criacao_falhou: %', v_r;
  END IF;
  IF (v_r->>'total')::numeric <> 3.80 THEN
    RAISE EXCEPTION 'total_legado_divergente: %', v_r->>'total';
  END IF;
  IF v_r->>'pagamento_status' IS DISTINCT FROM 'pago' THEN
    RAISE EXCEPTION 'pagamento_imediato_legado_divergente: %', v_r->>'pagamento_status';
  END IF;

  SELECT quantidade, produto_id, status, lote_id INTO v_res
    FROM public.reservas_estoque WHERE pedido_id = v_ped;
  IF NOT FOUND THEN RAISE EXCEPTION 'reserva_legada_ausente'; END IF;
  IF v_res.quantidade <> 2 THEN
    RAISE EXCEPTION 'quantidade_reservada_legada_divergente: %', v_res.quantidade;
  END IF;
  IF v_res.produto_id IS DISTINCT FROM v_prod OR v_res.status <> 'ativa' THEN
    RAISE EXCEPTION 'reserva_legada_sem_identidade_ou_status';
  END IF;

  SELECT kit_chave, kit_unidades_por_combo, quantidade, preco_unitario INTO v_item
    FROM public.pedido_itens WHERE pedido_id = v_ped;
  IF NOT FOUND THEN RAISE EXCEPTION 'item_legado_ausente'; END IF;
  IF v_item.kit_chave IS NOT NULL OR v_item.kit_unidades_por_combo IS NOT NULL THEN
    RAISE EXCEPTION 'item_legado_recebeu_campos_de_kit';
  END IF;
  IF v_item.quantidade <> 2 OR v_item.preco_unitario <> 1.90 THEN
    RAISE EXCEPTION 'item_legado_alterado';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.pedido_status_historico
     WHERE pedido_id = v_ped AND para_status = 'recebido'
  ) THEN
    RAISE EXCEPTION 'historico_legado_ausente';
  END IF;
END;
$$;

ROLLBACK;
\echo E02104_COMPATIBILIDADE_ANTERIOR_COM_ROLLBACK_OK
