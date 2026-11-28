-- SOMENTE LEITURA. Backup lógico da tabela que será escrita pela reconciliação.
-- Capturado fora do repositório antes de qualquer INSERT remoto.
SELECT coalesce(
  jsonb_agg(
    jsonb_build_object(
      'version', version,
      'name', name,
      'statements', statements
    ) ORDER BY version
  ),
  '[]'::jsonb
) AS historico
FROM supabase_migrations.schema_migrations;
