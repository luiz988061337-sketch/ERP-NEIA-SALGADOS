-- Ensaio LOCAL em cluster descartável (scripts/central-pg17).
-- Stubs mínimos das dependências da 0146 + 0147 + 0148. Nada aqui existe em
-- homologação ou produção e nada é aplicado em banco remoto.
\set ON_ERROR_STOP on

-- Roles do Supabase usadas pelos REVOKE/GRANT da 0146/0147/0148.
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

CREATE TYPE public.tipo_mov_estoque AS ENUM (
  'entrada_producao', 'entrada_manual', 'venda', 'reserva', 'liberacao', 'cancelamento',
  'perda', 'vencimento', 'ajuste', 'devolucao', 'degustacao'
);

CREATE TABLE IF NOT EXISTS public.lotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  codigo text NOT NULL,
  quantidade integer NOT NULL DEFAULT 0,
  restante integer NOT NULL DEFAULT 0,
  produzido_em date,
  validade date,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','esgotado','vencido')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (produto_id, codigo)
);

CREATE TABLE IF NOT EXISTS public.estoque_mov (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  quantidade integer NOT NULL,
  motivo text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.estoque_movimentacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  lote_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL,
  tipo public.tipo_mov_estoque NOT NULL,
  quantidade integer NOT NULL CHECK (quantidade != 0),
  saldo_anterior integer NOT NULL,
  saldo_posterior integer NOT NULL,
  referencia_id uuid,
  referencia_tipo text,
  usuario_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  observacao text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.registrar_mov_estoque(
  p_produto_id uuid,
  p_tipo public.tipo_mov_estoque,
  p_quantidade integer,
  p_lote_id uuid DEFAULT NULL,
  p_referencia_id uuid DEFAULT NULL,
  p_referencia_tipo text DEFAULT NULL,
  p_usuario_id uuid DEFAULT NULL,
  p_observacao text DEFAULT NULL,
  p_atualizar_estoque boolean DEFAULT TRUE
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_saldo_anterior integer;
  v_saldo_posterior integer;
BEGIN
  PERFORM * FROM public.produtos WHERE id = p_produto_id FOR UPDATE;
  SELECT estoque INTO v_saldo_anterior FROM public.produtos WHERE id = p_produto_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado: %', p_produto_id; END IF;
  v_saldo_posterior := v_saldo_anterior + p_quantidade;
  IF v_saldo_posterior < 0 THEN RAISE EXCEPTION 'Estoque não pode ficar negativo (produto: %, atual: %, tentando: %)', p_produto_id, v_saldo_anterior, p_quantidade; END IF;
  IF p_atualizar_estoque THEN
    UPDATE public.produtos SET estoque = v_saldo_posterior WHERE id = p_produto_id;
  END IF;
  INSERT INTO public.estoque_movimentacoes (
    produto_id, lote_id, tipo, quantidade,
    saldo_anterior, saldo_posterior,
    referencia_id, referencia_tipo, usuario_id, observacao
  ) VALUES (
    p_produto_id, p_lote_id, p_tipo, p_quantidade,
    v_saldo_anterior, v_saldo_posterior,
    p_referencia_id, p_referencia_tipo, p_usuario_id, p_observacao
  );
END;
$$;

CREATE TABLE IF NOT EXISTS public.reservas_estoque (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL,
  produto_id uuid REFERENCES public.produtos(id) ON DELETE SET NULL,
  lote_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL,
  quantidade integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa','liberada','consumida','cancelada')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reserva_consumos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL REFERENCES public.reservas_estoque(id) ON DELETE CASCADE,
  quantidade integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
