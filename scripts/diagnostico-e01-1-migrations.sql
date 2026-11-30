-- E01.1 — histórico recente de migrations, somente leitura.
SELECT version
FROM supabase_migrations.schema_migrations
ORDER BY version DESC
LIMIT 30;
