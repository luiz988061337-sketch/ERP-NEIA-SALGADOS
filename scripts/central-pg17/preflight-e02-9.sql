-- Inventário somente leitura para a futura janela de homologação.
-- A conexão deve ser conferida pela barreira de destino do ERP antes do psql.
BEGIN READ ONLY;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE name ~ '(vinculos_operacionais_salgados|acl_reserva_estoque_dia|pdv_retirada_sem_telefone|pdv_atomico_contrato|pdv_pagamento_posterior|catalogo_comercial|fabricacao_multipla|reserva_kits|baixa_embalagens)'
ORDER BY version;

SELECT to_regclass('public.sabores_estoque_vinculos') AS vinculos,
       to_regclass('public.pedido_item_componentes') AS componentes,
       to_regclass('public.comercial_combos') AS combos,
       to_regclass('public.comercial_embalagens') AS embalagens,
       to_regclass('public.comercial_combo_bebidas') AS combo_bebidas,
       to_regprocedure('public.consultar_contrato_fabricacao_multipla()') AS fabricacao,
       to_regprocedure('public.conferir_bebidas_kit(uuid,uuid)') AS conferir_bebidas,
       to_regprocedure('public.registrar_embalagens_pedido(uuid,uuid,jsonb,uuid,text)') AS baixa_embalagens;

SELECT p.oid::regprocedure AS assinatura, p.prosecdef AS security_definer, p.proacl AS permissoes,
       md5(pg_get_functiondef(p.oid)) AS hash_definicao
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'neia_operacao')
  AND p.proname IN ('criar_pedido_com_reserva', 'registrar_venda_pdv_atomica',
    'reservar_sabor_estoque', 'liberar_reserva_sabor', 'salvar_combo_comercial',
    'registrar_fabricacao_multipla', 'salvar_cadastro_embalagem', 'registrar_consumo_reserva',
    'reservar_pedido_atomico', 'liberar_pedido_atomico', 'cancelar_pedido_atomico',
    'conferir_bebidas_kit', 'registrar_embalagens_pedido', 'consumir_insumos_pedido_interno')
ORDER BY assinatura;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (tablename LIKE 'comercial_%' OR tablename IN ('sabores_estoque_vinculos', 'reservas_estoque'))
ORDER BY tablename, policyname;

SELECT count(*) AS sabores_cadastrados,
       count(produto_id) AS sabores_com_produto
FROM public.sabores_estoque;

SELECT count(*) AS configuracoes_proveniencia_ativas
FROM public.reserva_proveniencia_config WHERE id AND controlado;

ROLLBACK;
