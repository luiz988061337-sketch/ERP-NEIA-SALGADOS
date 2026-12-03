-- Ensaio LOCAL em cluster descartável (scripts/central-pg17).
-- Stubs mínimos das dependências da 0146 + 0147. Nada aqui existe em
-- homologação ou produção e nada é aplicado em banco remoto.
\set ON_ERROR_STOP on

-- Roles do Supabase usadas pelos REVOKE/GRANT da 0146/0147.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END $$;

-- auth.uid() de ensaio: lê a GUC neia.test_uid definida pelo teste.
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('neia.test_uid', true), '')::uuid
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
     WHERE t.typname = 'app_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.app_role AS ENUM
      ('admin', 'atendente', 'producao', 'financeiro', 'motoboy');
  END IF;
END $$;

-- Papéis de ensaio por usuário (o Supabase real usa a própria tabela de roles).
CREATE TABLE IF NOT EXISTS public.test_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.test_roles r
     WHERE r.user_id = _user_id AND r.role = _role
  );
$$;

-- Tabelas referenciadas pelas FKs e pelo preflight.
CREATE TABLE IF NOT EXISTS public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  preco numeric,
  estoque integer NOT NULL DEFAULT 0,
  estoque_minimo integer NOT NULL DEFAULT 0,
  disponivel boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.sabores_estoque (
  chave text PRIMARY KEY,
  categoria text NOT NULL,
  nome text NOT NULL,
  ordem smallint NOT NULL,
  produto_id uuid
);

CREATE TABLE IF NOT EXISTS public.sabores_estoque_vinculos (
  sabor_chave text PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS public.pedido_item_componentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);

CREATE TABLE IF NOT EXISTS public.insumos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  estoque_atual numeric NOT NULL DEFAULT 0
);
