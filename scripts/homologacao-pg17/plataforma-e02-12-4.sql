-- E02.12.4.1 — fixture de plataforma para o ensaio local em PostgreSQL 17.
--
-- A tabela public.sabores_estoque existe no Supabase de homologação, mas não é
-- criada por nenhuma migration versionada do repositório. Sem ela, a cadeia
-- limpa para na 0129. Este arquivo cria SOMENTE a estrutura ausente, com o
-- mesmo contrato consumido por 0128/0129/0148, para que a instalação local
-- descartável possa aplicar 0124-0160. Nada é executado remotamente.
BEGIN;

-- 0128 registra o próprio histórico em supabase_migrations.schema_migrations.
-- O harness limpo não cria esse schema (ele é da plataforma Supabase).
CREATE SCHEMA IF NOT EXISTS supabase_migrations;
CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
  version    text PRIMARY KEY,
  name       text,
  statements text[]
);

CREATE TABLE IF NOT EXISTS public.sabores_estoque (
  chave      text PRIMARY KEY,
  nome       text NOT NULL,
  ordem      integer NOT NULL UNIQUE,
  produto_id uuid REFERENCES public.produtos(id) ON DELETE SET NULL,
  ativo      boolean NOT NULL DEFAULT true
);

ALTER TABLE public.sabores_estoque ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sabores_estoque equipe" ON public.sabores_estoque;
CREATE POLICY "sabores_estoque equipe" ON public.sabores_estoque FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'producao')
      OR public.has_role(auth.uid(),'atendente') OR public.has_role(auth.uid(),'financeiro'));

REVOKE ALL ON public.sabores_estoque FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sabores_estoque TO authenticated;

COMMIT;
