-- SOMENTE LEITURA. Confere o histórico oficial e os objetos das migrations
-- 0143/0144 em homologação, sem escrever, reaplicar ou inventar versões.
SELECT jsonb_pretty(jsonb_build_object(
  'total_versoes', (SELECT count(*) FROM supabase_migrations.schema_migrations),
  'ultima_versao', (SELECT max(version) FROM supabase_migrations.schema_migrations),
  'versao_0142', (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261128071000'),
  'versao_0143', (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261128071001'),
  'versao_0144', (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261128071002'),
  'nomes', (SELECT coalesce(jsonb_agg(jsonb_build_object('version', version, 'name', name) ORDER BY version), '[]'::jsonb)
            FROM supabase_migrations.schema_migrations
            WHERE version IN ('20261128071000','20261128071001','20261128071002')),
  'rpc_0144', (SELECT coalesce(jsonb_agg(p.oid::regprocedure::text ORDER BY 1), '[]'::jsonb)
               FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = 'public' AND p.proname = 'registrar_venda_pdv_atomica'),
  'colunas_0144', (SELECT coalesce(jsonb_agg(column_name ORDER BY column_name), '[]'::jsonb)
                   FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'pedido_pagamento_eventos'
                     AND column_name IN ('origem','caixa_sessao_id'))
)) AS info;
