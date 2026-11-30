-- E01.1 — presença de tabelas, somente leitura.
SELECT t.table_name, t.table_type,
       (SELECT count(*)
        FROM information_schema.columns AS c
        WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name) AS colunas
FROM information_schema.tables AS t
WHERE t.table_schema = 'public'
  AND t.table_name IN (
    'sabores_estoque', 'produtos', 'precificacao_config', 'fichas_tecnicas',
    'ficha_itens', 'pedido_item_componentes', 'config_entrega', 'loja_config'
  )
ORDER BY t.table_name;
