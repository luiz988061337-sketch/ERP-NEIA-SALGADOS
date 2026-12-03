-- Inventário somente leitura para a futura janela de homologação.
-- A conexão deve ser conferida pela barreira de destino do ERP antes do psql.
BEGIN READ ONLY;

SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE name ~ '(vinculos_operacionais_salgados|acl_reserva_estoque_dia|pdv_retirada_sem_telefone|pdv_atomico_contrato|pdv_pagamento_posterior|catalogo_comercial|fabricacao_multipla)'
ORDER BY version;

SELECT to_regclass('public.sabores_estoque_vinculos') AS vinculos,
       to_regclass('public.pedido_item_componentes') AS componentes,
       to_regclass('public.comercial_combos') AS combos,
       to_regclass('public.comercial_embalagens') AS embalagens,
       to_regclass('public.comercial_combo_bebidas') AS combo_bebidas,
       to_regprocedure('public.consultar_contrato_fabricacao_multipla()') AS fabricacao;

SELECT p.oid::regprocedure AS assinatura, p.prosecdef AS security_definer, p.proacl AS permissoes,
       md5(pg_get_functiondef(p.oid)) AS hash_definicao
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('criar_pedido_com_reserva', 'registrar_venda_pdv_atomica',
    'reservar_sabor_estoque', 'liberar_reserva_sabor', 'salvar_combo_comercial',
    'registrar_fabricacao_multipla', 'salvar_cadastro_embalagem')
ORDER BY assinatura;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (tablename LIKE 'comercial_%' OR tablename IN ('sabores_estoque_vinculos', 'reservas_estoque'))
ORDER BY tablename, policyname;

SELECT count(*) AS sabores_cadastrados,
       count(produto_id) AS sabores_com_produto
FROM public.sabores_estoque;

ROLLBACK;
