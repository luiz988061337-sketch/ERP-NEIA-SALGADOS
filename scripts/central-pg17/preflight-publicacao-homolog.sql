-- Preflight SOMENTE LEITURA em homologação (lflzlcqinarrcgncafol).
-- Nenhum INSERT/UPDATE/DELETE/DDL. Nenhuma credencial ou e-mail é exibido.

SELECT current_setting('server_version') AS versao,
       current_database() AS banco,
       current_user AS executor,
       (SELECT count(*) FROM supabase_migrations.schema_migrations) AS total_versoes,
       (SELECT max(version) FROM supabase_migrations.schema_migrations) AS ultima_versao;

SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;

-- Estado das migrations candidatas e da 0142.
SELECT count(*) AS versao0142 FROM supabase_migrations.schema_migrations WHERE version = '20261128071000';
SELECT count(*) AS versao0143 FROM supabase_migrations.schema_migrations WHERE version = '20261128071001';
SELECT count(*) AS versao0144 FROM supabase_migrations.schema_migrations WHERE version = '20261128071002';
SELECT column_name FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'pedido_pagamento_eventos'
   AND column_name IN ('origem', 'caixa_sessao_id') ORDER BY column_name;
SELECT p.oid::regprocedure AS rpc
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.proname IN ('registrar_pagamento_pedido_efetivo', 'verificar_recebimento_por_chave',
                     'registrar_venda_pdv_atomica')
 ORDER BY 1;

-- Ledger canônico e preservação histórica.
SELECT count(*) AS eventos, sum(valor_centavos) AS centavos,
       min(created_at) AS primeiro, max(created_at) AS ultimo
  FROM public.pedido_pagamento_eventos;
SELECT count(*) FILTER (WHERE forma_pagamento_efetiva IS NULL) AS sem_forma_efetiva,
       count(*) FILTER (WHERE troco_centavos IS NOT NULL) AS com_troco,
       count(*) FILTER (WHERE chave_idempotencia LIKE 'pedido:confirmacao:%') AS chaves_0106
  FROM public.pedido_pagamento_eventos;
SELECT relrowsecurity AS rls FROM pg_class WHERE oid = 'public.pedido_pagamento_eventos'::regclass;
SELECT count(*) AS policies FROM pg_policy;
SELECT count(*) AS triggers FROM pg_trigger WHERE NOT tgisinternal;

-- Dados operacionais existentes, sem valores pessoais.
SELECT count(*) AS pedidos, max(created_at) AS ultimo_pedido FROM public.pedidos;
SELECT count(*) AS sessoes, count(*) FILTER (WHERE status = 'aberta') AS abertas FROM public.caixa_sessoes;
SELECT count(*) AS reservas FROM public.reservas_estoque;
SELECT count(*) AS produtos, coalesce(sum(estoque), 0) AS estoque_total FROM public.produtos;
SELECT count(*) AS eventos_conta, coalesce(sum(valor_centavos), 0) AS centavos_conta FROM public.conta_pagamento_eventos;

-- Perfis e capacidades (somente identificadores; sem e-mails).
SELECT count(*) AS usuarios_auth FROM auth.users;
SELECT user_id, role FROM public.user_roles ORDER BY role, user_id;
SELECT usuario, capacidade, concedido_em FROM neia_operacao.financeiro_capacidades
 ORDER BY usuario, capacidade;

-- Permissões das RPCs envolvidas.
SELECT has_function_privilege('authenticated',
         'public.registrar_pagamento_pedido_efetivo(uuid,bigint,text,text,bigint,boolean)', 'EXECUTE') AS rpc0142_auth,
       has_function_privilege('anon',
         'public.registrar_pagamento_pedido_efetivo(uuid,bigint,text,text,bigint,boolean)', 'EXECUTE') AS rpc0142_anon,
       has_function_privilege('authenticated', 'public.verificar_recebimento_por_chave(text)', 'EXECUTE') AS chave_auth,
       CASE WHEN to_regprocedure('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)') IS NULL
            THEN 'ausente' ELSE
            has_function_privilege('authenticated',
              'public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)', 'EXECUTE')::text
       END AS venda_auth;

-- Dependências exigidas pela 0143/0144.
SELECT to_regprocedure('public.reservar_pedido_atomico(uuid)') AS reserva,
       to_regprocedure('public.pedido_cobertura_reserva(uuid)') AS cobertura,
       to_regprocedure('public.distancia_linha_reta_km(double precision,double precision,double precision,double precision)') AS distancia,
       to_regprocedure('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)') AS criacao;
SELECT to_regclass('public.caixa_sessoes') AS caixa,
       to_regclass('public.reservas_estoque') AS reservas,
       to_regclass('public.pedido_status_historico') AS historico,
       to_regclass('public.produtos') AS produtos;
