-- SOMENTE LEITURA. Confere que os arquivos 0143/0144 correspondem aos objetos
-- já aplicados em homologação, antes do registro no histórico oficial.
-- Nenhuma credencial, e-mail ou dado operacional é exibido.
SELECT jsonb_pretty(jsonb_build_object(
  'versoes_candidatas', jsonb_build_object(
    '0143', '20261128071001',
    '0144', '20261128071002'
  ),
  'conflito_0143', (SELECT count(*) FROM supabase_migrations.schema_migrations
                     WHERE version = '20261128071001'),
  'conflito_0144', (SELECT count(*) FROM supabase_migrations.schema_migrations
                     WHERE version = '20261128071002'),
  'nome_conflitante', (SELECT coalesce(jsonb_agg(jsonb_build_object('version', version, 'name', name)), '[]'::jsonb)
                        FROM supabase_migrations.schema_migrations
                        WHERE name IN ('pdv_retirada_sem_telefone_0143','pdv_atomico_contrato_0142_0144')),
  'funcao_0143_presente', (SELECT to_regprocedure('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)') IS NOT NULL),
  'funcao_0143_regra_pdv_retirada', (
    SELECT position($m$v_canal = 'pdv' AND v_tipo_entrega = 'retirada'$m$
                   IN pg_get_functiondef('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure)) > 0
  ),
  'funcao_0143_sem_telefone_valido', (
    SELECT position($m$ELSIF NOT (v_canal = 'pdv' AND v_tipo_entrega = 'retirada')$m$
                   IN pg_get_functiondef('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure)) > 0
  ),
  'funcao_0144_presente', (SELECT to_regprocedure('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)') IS NOT NULL),
  'funcao_0144_chama_rpc_0142', (
    SELECT position($m$public.registrar_pagamento_pedido_efetivo$m$
                   IN pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure)) > 0
  ),
  'funcao_0144_chave_derivada', (
    SELECT position($m$'pdv:' || v_pedido_id::text$m$
                   IN pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure)) > 0
  ),
  'colunas_0144', (SELECT coalesce(jsonb_agg(column_name ORDER BY column_name), '[]'::jsonb)
                   FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'pedido_pagamento_eventos'
                     AND column_name IN ('origem','caixa_sessao_id')),
  'constraints_0144', (SELECT coalesce(jsonb_agg(conname ORDER BY conname), '[]'::jsonb)
                       FROM pg_constraint
                       WHERE conname IN ('pedido_pagamento_eventos_origem_check','pedido_pagamento_eventos_caixa_sessao_fk')),
  'indice_0144', (SELECT count(*) FROM pg_indexes
                  WHERE schemaname = 'public' AND indexname = 'pedido_pagamento_eventos_caixa_sessao_idx'),
  'grants_venda', jsonb_build_object(
    'authenticated', has_function_privilege('authenticated'::regrole,
      'public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure, 'EXECUTE'),
    'anon', has_function_privilege('anon'::regrole,
      'public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure, 'EXECUTE')
  ),
  'grants_consulta', jsonb_build_object(
    'authenticated', has_function_privilege('authenticated'::regrole,
      'public.verificar_recebimento_por_chave(text)'::regprocedure, 'EXECUTE'),
    'service_role', has_function_privilege('service_role'::regrole,
      'public.verificar_recebimento_por_chave(text)'::regprocedure, 'EXECUTE')
  )
)) AS info;
