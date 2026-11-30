-- E01.1 — políticas RLS das tabelas investigadas, somente leitura.
SELECT schemaname, tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'sabores_estoque', 'fichas_tecnicas', 'ficha_itens',
    'config_entrega', 'loja_config'
  )
ORDER BY tablename, policyname;
