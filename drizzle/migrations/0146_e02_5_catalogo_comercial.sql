-- E02.5 — PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
-- Persistência de catálogo, preços e combos. Não altera 0143/0144/0145,
-- não reabre componentes no PDV e não importa localStorage automaticamente.
BEGIN;

-- A ponte de identidade canônica é obrigatória e falha antes de criar dados.
DO $$
BEGIN
  IF to_regclass('public.sabores_estoque_vinculos') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique e reconcile 0129 antes do catalogo E02.5';
  END IF;
  IF to_regclass('public.pedido_item_componentes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: pedido_item_componentes';
  END IF;
END $$;

CREATE TABLE public.comercial_produto_config (
  produto_id uuid PRIMARY KEY REFERENCES public.produtos(id) ON DELETE CASCADE,
  monte_combo boolean NOT NULL DEFAULT true,
  venda_sabor_50 boolean NOT NULL DEFAULT true,
  venda_congelada boolean NOT NULL DEFAULT false,
  disponivel_pdv boolean NOT NULL DEFAULT true,
  disponivel_cardapio boolean NOT NULL DEFAULT true,
  preco_sabor_50_centavos integer CHECK (preco_sabor_50_centavos > 0),
  preco_congelado_centavos integer CHECK (preco_congelado_centavos > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.comercial_categoria_precos (
  categoria_sabor text NOT NULL CHECK (categoria_sabor IN ('fritos','mini-pasteis','assados','empadas','mini-pizzas')),
  modalidade text NOT NULL CHECK (modalidade IN ('monte_combo','sabor_50','congelado')),
  preco_centavos integer NOT NULL CHECK (preco_centavos > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (categoria_sabor, modalidade)
);

CREATE TABLE public.comercial_combos (
  chave text PRIMARY KEY CHECK (char_length(chave) BETWEEN 3 AND 120),
  nome text NOT NULL CHECK (char_length(nome) >= 3),
  descricao text NOT NULL DEFAULT '',
  imagem_url text,
  categoria text NOT NULL CHECK (categoria IN ('Fritos','Mini Pastéis','Assados','Mini Empadas','Mini Pizzas','Variados')),
  composicao text NOT NULL CHECK (composicao IN ('fixa','personalizada')),
  quantidade_base integer NOT NULL CHECK (quantidade_base > 0 AND quantidade_base % 50 = 0),
  preco_base_centavos integer NOT NULL CHECK (preco_base_centavos > 0),
  desconto_centavos integer CHECK (desconto_centavos >= 0 AND desconto_centavos < preco_base_centavos),
  disponivel boolean NOT NULL DEFAULT false,
  disponivel_pdv boolean NOT NULL DEFAULT true,
  disponivel_cardapio boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (composicao = 'fixa' OR categoria <> 'Variados')
);

CREATE TABLE public.comercial_combo_sabores (
  combo_chave text NOT NULL REFERENCES public.comercial_combos(chave) ON DELETE CASCADE,
  sabor_chave text NOT NULL REFERENCES public.sabores_estoque(chave),
  quantidade integer CHECK (quantidade > 0),
  PRIMARY KEY (combo_chave, sabor_chave)
);

CREATE TABLE public.comercial_bebidas (
  chave text PRIMARY KEY,
  nome text NOT NULL,
  preco_centavos integer NOT NULL CHECK (preco_centavos > 0),
  produto_id uuid UNIQUE REFERENCES public.produtos(id)
);

CREATE TABLE public.comercial_combo_bebidas (
  combo_chave text NOT NULL REFERENCES public.comercial_combos(chave) ON DELETE CASCADE,
  bebida_chave text NOT NULL REFERENCES public.comercial_bebidas(chave),
  quantidade integer NOT NULL CHECK (quantidade > 0),
  PRIMARY KEY (combo_chave, bebida_chave)
);

CREATE TABLE public.comercial_operacoes (
  chave_idempotencia uuid PRIMARY KEY,
  fingerprint text NOT NULL,
  resposta jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.comercial_produto_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_categoria_precos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_combos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_combo_sabores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_bebidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_combo_bebidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comercial_operacoes ENABLE ROW LEVEL SECURITY;

-- Leitura da equipe; escrita direta permanece bloqueada. A RPC administrativa
-- deve validar admin, composição, vínculos e idempotência antes da ativação.
CREATE POLICY comercial_produto_config_leitura ON public.comercial_produto_config
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role) OR
    public.has_role(auth.uid(), 'atendente'::public.app_role)
  );
CREATE POLICY comercial_categoria_precos_leitura ON public.comercial_categoria_precos
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role) OR
    public.has_role(auth.uid(), 'atendente'::public.app_role)
  );
CREATE POLICY comercial_combos_leitura ON public.comercial_combos
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role) OR
    public.has_role(auth.uid(), 'atendente'::public.app_role)
  );
CREATE POLICY comercial_combo_sabores_leitura ON public.comercial_combo_sabores
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role) OR
    public.has_role(auth.uid(), 'atendente'::public.app_role)
  );
CREATE POLICY comercial_bebidas_leitura ON public.comercial_bebidas
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY comercial_combo_bebidas_leitura ON public.comercial_combo_bebidas
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Nenhuma policy de escrita e nenhum acesso anônimo direto a dados operacionais.
REVOKE ALL ON public.comercial_produto_config FROM PUBLIC, anon;
REVOKE ALL ON public.comercial_categoria_precos FROM PUBLIC, anon;
REVOKE ALL ON public.comercial_combos FROM PUBLIC, anon;
REVOKE ALL ON public.comercial_combo_sabores FROM PUBLIC, anon;
REVOKE ALL ON public.comercial_bebidas, public.comercial_combo_bebidas FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.comercial_operacoes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.comercial_produto_config TO authenticated;
GRANT SELECT ON public.comercial_categoria_precos TO authenticated;
GRANT SELECT ON public.comercial_combos TO authenticated;
GRANT SELECT ON public.comercial_combo_sabores TO authenticated;
GRANT SELECT ON public.comercial_bebidas, public.comercial_combo_bebidas TO authenticated;

-- A ativação remota exige RPC posterior com validação transacional de vínculos,
-- preço, categoria e disponibilidade. Este artefato não ativa os 25 rascunhos.
COMMIT;
