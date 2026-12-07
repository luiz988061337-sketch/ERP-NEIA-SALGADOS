-- Fingerprint do estado afetado e dos contratos que autorizam a publicação.
-- Ordenação independente do locale. Nenhuma linha de negócio sai do banco.
WITH relacoes AS (
  SELECT c.*, n.nspname
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE (n.nspname IN ('public','neia_operacao','supabase_migrations')
         OR (n.nspname,c.relname) = ('auth','users'))
    AND (n.nspname,c.relname) <> ('neia_operacao','e02107_publicacao')
    AND c.relkind IN ('r','p','v','m','S','f')
), dados AS (
  SELECT nspname, relname, pg_catalog.xpath('/table/row/hash/text()', pg_catalog.query_to_xml(
    pg_catalog.format(
      'SELECT md5(coalesce(string_agg(to_jsonb(t)::text, E''\\n'' ORDER BY to_jsonb(t)::text COLLATE "C"), '''')) AS hash FROM %s t',
      CASE WHEN nspname = 'auth' THEN
        '(SELECT id, role, email_confirmed_at, banned_until, deleted_at, raw_app_meta_data FROM auth.users)'
      ELSE pg_catalog.format('%I.%I',nspname,relname) END
    ),false,false,'')) AS hash
  FROM relacoes
  WHERE relkind IN ('r','p','m')
), definicoes AS (
  SELECT jsonb_build_array('schema',nspname,pg_get_userbyid(nspowner),nspacl) AS item
  FROM pg_catalog.pg_namespace
  WHERE nspname IN ('public','neia_operacao','supabase_migrations','auth')
  UNION ALL
  SELECT jsonb_build_array('relação',nspname,relname,relkind,pg_get_userbyid(relowner),
    relacl,relrowsecurity,relforcerowsecurity,reloptions,relreplident,
    CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid) END)
  FROM relacoes
  UNION ALL
  SELECT jsonb_build_array('coluna',r.nspname,r.relname,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),
    a.attnotnull,a.attidentity,a.attgenerated,a.attacl,a.attcollation::regcollation::text,
    pg_get_expr(d.adbin,d.adrelid))
  FROM relacoes r JOIN pg_catalog.pg_attribute a ON a.attrelid = r.oid
  LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
  WHERE a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT jsonb_build_array('restrição',r.nspname,r.relname,c.conname,pg_get_constraintdef(c.oid),c.convalidated)
  FROM relacoes r JOIN pg_catalog.pg_constraint c ON c.conrelid = r.oid
  UNION ALL
  SELECT jsonb_build_array('índice',r.nspname,r.relname,pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready)
  FROM relacoes r JOIN pg_catalog.pg_index i ON i.indrelid = r.oid
  UNION ALL
  SELECT jsonb_build_array('gatilho',r.nspname,r.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid))
  FROM relacoes r JOIN pg_catalog.pg_trigger t ON t.tgrelid = r.oid
  WHERE NOT t.tgisinternal
  UNION ALL
  SELECT jsonb_build_array('política',p.schemaname,p.tablename,p.policyname,p.permissive,p.roles,p.cmd,p.qual,p.with_check)
  FROM pg_catalog.pg_policies p JOIN relacoes r ON (p.schemaname,p.tablename) = (r.nspname,r.relname)
  UNION ALL
  SELECT jsonb_build_array('rotina',n.nspname,p.proname,pg_get_userbyid(p.proowner),p.proacl,pg_get_functiondef(p.oid))
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE p.prokind <> 'a' AND
    (n.nspname IN ('public','neia_operacao','supabase_migrations')
     OR (n.nspname = 'auth' AND p.proname IN ('uid','jwt','role','email')))
  UNION ALL
  SELECT jsonb_build_array('sequência',s.schemaname,s.sequencename,s.sequenceowner,s.data_type::text,
    s.start_value,s.min_value,s.max_value,s.increment_by,s.cycle,s.cache_size,s.last_value)
  FROM pg_catalog.pg_sequences s JOIN relacoes r ON (s.schemaname,s.sequencename) = (r.nspname,r.relname)
  UNION ALL
  SELECT jsonb_build_array('dados',nspname,relname,hash::text) FROM dados
  UNION ALL
  SELECT jsonb_build_array('enum', n.nspname,t.typname,e.enumlabel,e.enumsortorder)
  FROM pg_catalog.pg_enum e JOIN pg_catalog.pg_type t ON t.oid = e.enumtypid
  JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname IN ('public','neia_operacao','supabase_migrations')
  UNION ALL
  SELECT jsonb_build_array('privilégios padrão',pg_get_userbyid(d.defaclrole),
    coalesce(n.nspname,''),d.defaclobjtype,d.defaclacl)
  FROM pg_catalog.pg_default_acl d LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  WHERE d.defaclnamespace = 0 OR n.nspname IN ('public','neia_operacao','supabase_migrations')
  UNION ALL
  SELECT jsonb_build_array('papel',rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,
    rolreplication,rolbypassrls,rolconfig) FROM pg_catalog.pg_roles
  WHERE rolname IN ('postgres','supabase_admin','authenticator','anon','authenticated','service_role')
  UNION ALL
  SELECT jsonb_build_array('participação',pg_get_userbyid(roleid),pg_get_userbyid(member),
    pg_get_userbyid(grantor),admin_option,inherit_option,set_option)
  FROM pg_catalog.pg_auth_members
  WHERE pg_get_userbyid(member) IN ('postgres','supabase_admin','authenticator','anon','authenticated','service_role')
)
SELECT md5(string_agg(item::text,E'\n' ORDER BY item::text COLLATE "C")) FROM definicoes;
