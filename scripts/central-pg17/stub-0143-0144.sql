-- Stub sintético somente para ensaio local de 0143/0144 em PostgreSQL 17.
-- Não é aplicado a homologação nem a produção. Fornece apenas o contrato
-- mínimo necessário para criar/executar as funções sob teste.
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
END;
$$;

CREATE SCHEMA auth;
CREATE SCHEMA neia_operacao;

CREATE TYPE public.app_role AS ENUM ('admin', 'financeiro', 'atendente');

CREATE TABLE public.test_ctx (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  uid uuid NOT NULL,
  papel public.app_role NOT NULL,
  capacidades text[] NOT NULL DEFAULT '{}'::text[]
);

INSERT INTO public.test_ctx (id, uid, papel, capacidades)
VALUES (true, '11111111-1111-1111-1111-111111111111'::uuid, 'admin', ARRAY['receber_pagamento']);

CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT uid FROM public.test_ctx WHERE id
$$;

CREATE FUNCTION public.has_role(p_uid uuid, p_papel public.app_role)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT p_uid = uid AND papel = p_papel FROM public.test_ctx WHERE id
$$;

CREATE FUNCTION neia_operacao.tem_capacidade(p_uid uuid, p_capacidade text)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT p_uid = uid AND p_capacidade = ANY(capacidades) FROM public.test_ctx WHERE id
$$;

CREATE TABLE public.pedidos (
  id uuid PRIMARY KEY,
  numero text,
  user_id uuid,
  cliente_nome text,
  telefone text,
  endereco text,
  bairro text,
  cidade text,
  tipo_entrega text,
  status text NOT NULL DEFAULT 'recebido',
  forma_pagamento text,
  pagamento_modalidade text,
  pagamento_status text NOT NULL DEFAULT 'pendente',
  pagamento_em timestamptz,
  subtotal numeric(10,2) NOT NULL DEFAULT 0,
  taxa_entrega numeric(10,2) NOT NULL DEFAULT 0,
  desconto numeric(10,2) NOT NULL DEFAULT 0,
  total numeric(10,2) NOT NULL DEFAULT 0,
  cupom text,
  agendado_para timestamptz,
  observacoes text NOT NULL DEFAULT '',
  retirado_em timestamptz
);

CREATE TABLE public.pedido_pagamento_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id),
  tipo text NOT NULL,
  valor_centavos bigint NOT NULL,
  forma_pagamento text NOT NULL DEFAULT 'outro',
  forma_pagamento_efetiva text,
  valor_entregue_centavos bigint,
  troco_centavos bigint,
  chave_idempotencia text UNIQUE,
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pedido_status_historico (
  id bigserial PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id),
  de_status text,
  para_status text,
  motivo text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pedido_itens (
  id bigserial PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id),
  produto_id uuid,
  nome text,
  preco_unitario numeric(10,2) NOT NULL DEFAULT 0,
  quantidade integer NOT NULL DEFAULT 1,
  observacao text
);

CREATE TABLE public.pedido_item_componentes (
  id bigserial PRIMARY KEY,
  pedido_item_id bigint NOT NULL REFERENCES public.pedido_itens(id),
  produto_id uuid,
  quantidade integer NOT NULL DEFAULT 0
);

CREATE TABLE public.pedido_edicoes_auditoria (
  id bigserial PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id),
  campo text NOT NULL,
  valor_anterior text,
  valor_novo text,
  motivo text NOT NULL,
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.produtos (
  id uuid PRIMARY KEY,
  categoria_id uuid,
  nome text NOT NULL,
  preco numeric(10,2) NOT NULL DEFAULT 0,
  preco_promocional numeric(10,2),
  disponivel boolean NOT NULL DEFAULT true,
  estoque integer NOT NULL DEFAULT 0,
  tipo_venda text NOT NULL DEFAULT 'unidade'
);

CREATE TABLE public.categorias (id uuid PRIMARY KEY, slug text);
CREATE TABLE public.cupons (id bigserial PRIMARY KEY, codigo text, ativo boolean DEFAULT true);

CREATE TABLE public.loja_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  endereco text,
  bairro text,
  cidade text,
  taxa_entrega numeric(10,2) NOT NULL DEFAULT 0
);
INSERT INTO public.loja_config (id, endereco, bairro, cidade, taxa_entrega)
VALUES (true, 'Loja', 'Centro', 'Cidade', 0);

CREATE TABLE public.config_entrega (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  aceitar_entregas boolean NOT NULL DEFAULT true,
  origem_lat double precision,
  origem_lng double precision,
  distancia_max_ativa boolean NOT NULL DEFAULT false,
  distancia_max_km numeric(10,2) NOT NULL DEFAULT 0,
  valor_por_km numeric(10,2) NOT NULL DEFAULT 0,
  taxa_minima_ativa boolean NOT NULL DEFAULT false,
  taxa_minima numeric(10,2) NOT NULL DEFAULT 0,
  gratis_ativa boolean NOT NULL DEFAULT false,
  gratis_acima numeric(10,2) NOT NULL DEFAULT 0,
  ajuste_manual boolean NOT NULL DEFAULT false,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.caixa_sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL CHECK (status IN ('aberta', 'fechada')),
  responsavel uuid,
  aberta_em timestamptz NOT NULL DEFAULT now(),
  fechada_em timestamptz
);

CREATE FUNCTION public.reservar_pedido_atomico(p_pedido_id uuid)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('status', 'reservado', 'pedido_id', p_pedido_id)
$$;

CREATE FUNCTION public.pedido_cobertura_reserva(p_pedido_id uuid)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('status', 'coberto', 'pedido_id', p_pedido_id)
$$;

CREATE FUNCTION public.distancia_linha_reta_km(
  p_lat1 double precision, p_lng1 double precision,
  p_lat2 double precision, p_lng2 double precision
)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT 0::numeric
$$;

CREATE OR REPLACE FUNCTION public.test_assert(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'ASSERT: %', p_mensagem;
  END IF;
END;
$$;
