-- E01.1 — contagens somente leitura nas tabelas existentes em homologação.
SELECT 'sabores_estoque' AS fonte, count(*) AS total,
       count(*) FILTER (WHERE produto_id IS NOT NULL) AS com_produto,
       count(DISTINCT chave) AS chaves_unicas,
       count(DISTINCT nome) AS nomes_unicos,
       min(ordem) AS ordem_min, max(ordem) AS ordem_max
FROM public.sabores_estoque
UNION ALL
SELECT 'produtos', count(*), NULL, NULL, NULL, NULL, NULL
FROM public.produtos
UNION ALL
SELECT 'fichas_tecnicas', count(*), NULL, NULL, NULL, NULL, NULL
FROM public.fichas_tecnicas
UNION ALL
SELECT 'ficha_itens', count(*), NULL, NULL, NULL, NULL, NULL
FROM public.ficha_itens
UNION ALL
SELECT 'pedido_item_componentes', count(*), NULL, NULL, NULL, NULL, NULL
FROM public.pedido_item_componentes;
