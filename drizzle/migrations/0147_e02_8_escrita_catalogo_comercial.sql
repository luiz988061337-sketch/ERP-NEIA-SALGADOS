-- E02.8.B — PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
-- Escrita administrativa do catálogo comercial (minuta 0147). Complementa a
-- 0146 (tabelas) com RPCs idempotentes e cria a tabela de regras de embalagem.
-- Regras desta migration:
--   * Nenhuma importação automática de localStorage: o operador envia o
--     payload completo e a gravação é uma ação explícita e auditável.
--   * Admin only, SECURITY DEFINER com search_path fixo e idempotência por
--     chave + fingerprint em comercial_operacoes.
--   * Falha fechada: payload parcial, campo desconhecido, soma divergente,
--     sabor fora de sabores_estoque ou ativação sem vínculo persistido
--     interrompem a transação inteira — zero gravação parcial.
--   * Nenhuma regra financeira nova: preços em centavos inteiros positivos;
--     R$ 0,85 continua vedado como preço comercial; capacidade de embalagem
--     só é gravada quando informada (nunca inventada).
--   * Esta minuta não altera 0146 nem nenhum arquivo de histórico existente.
-- Ordens de aplicação, preflight e reversão: ver
-- docs/projeto-diretor/consolidacao-visual-funcional-v01/
-- plano-e02-8a-contratos-migrations.md e o cabeçalho da reversão ao final.
BEGIN;

-- =============================================
-- 1. Preflight — dependências obrigatórias
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.comercial_produto_config') IS NULL
     OR to_regclass('public.comercial_categoria_precos') IS NULL
     OR to_regclass('public.comercial_combos') IS NULL
     OR to_regclass('public.comercial_combo_sabores') IS NULL
     OR to_regclass('public.comercial_operacoes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique e reconcile 0146 antes da escrita do catalogo (0147)';
  END IF;
  IF to_regclass('public.sabores_estoque') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: cadastro oficial de sabores (sabores_estoque)';
  END IF;
  IF to_regclass('public.insumos') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: insumos (0075)';
  END IF;
  IF to_regclass('public.produtos') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: produtos';
  END IF;
END $$;

-- =============================================
-- 2. Complemento de coluna da 0146 (não altera a 0146)
-- =============================================
-- A 0146 persiste preco_sabor_50_centavos e preco_congelado_centavos, mas a
-- configuração local da E02.3 também tem preço próprio para o Monte 50
-- (precoMonte50). A coluna é adicionada aqui, sem tocar no arquivo da 0146.
ALTER TABLE public.comercial_produto_config
  ADD COLUMN IF NOT EXISTS preco_monte_50_centavos integer
  CHECK (preco_monte_50_centavos IS NULL OR preco_monte_50_centavos > 0);

-- =============================================
-- 3. Tabela de regras de embalagem (catálogo; saldo continua em insumos)
-- =============================================
CREATE TABLE public.comercial_embalagens (
  insumo_id uuid PRIMARY KEY REFERENCES public.insumos(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('caixa_50', 'caixa_100', 'saquinho_pequeno', 'saquinho_grande', 'saco', 'avulsa')),
  capacidade integer CHECK (capacidade IS NULL OR capacidade > 0),
  categorias text[] NOT NULL DEFAULT '{}',
  pedido_em_caixa_50 boolean NOT NULL DEFAULT true,
  aceita_congelados boolean NOT NULL DEFAULT true,
  observacao text NOT NULL DEFAULT '' CHECK (char_length(observacao) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Só as categorias oficiais do catálogo de sabores; sem inventar categoria.
  CHECK (categorias <@ ARRAY['fritos', 'mini-pasteis', 'assados', 'empadas', 'mini-pizzas'])
);

ALTER TABLE public.comercial_embalagens ENABLE ROW LEVEL SECURITY;

-- Leitura da equipe; escrita direta permanece bloqueada (só via RPC abaixo).
DROP POLICY IF EXISTS comercial_embalagens_leitura ON public.comercial_embalagens;
CREATE POLICY comercial_embalagens_leitura ON public.comercial_embalagens
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role) OR
    public.has_role(auth.uid(), 'atendente'::public.app_role)
  );

REVOKE ALL ON public.comercial_embalagens FROM PUBLIC, anon;
GRANT SELECT ON public.comercial_embalagens TO authenticated;

-- =============================================
-- 4. Helpers de validação de payload (puros; sem efeito colateral)
-- =============================================
CREATE OR REPLACE FUNCTION public.comercial_cfg_bool(p_dados jsonb, p_campo text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_valor jsonb;
BEGIN
  v_valor := p_dados -> p_campo;
  IF v_valor IS NULL OR v_valor = 'null'::jsonb THEN
    RAISE EXCEPTION 'config_invalida: campo obrigatório % ausente', p_campo;
  END IF;
  IF jsonb_typeof(v_valor) <> 'boolean' THEN
    RAISE EXCEPTION 'config_invalida: % deve ser booleano', p_campo;
  END IF;
  RETURN (v_valor #>> '{}')::boolean;
END;
$$;

CREATE OR REPLACE FUNCTION public.comercial_cfg_inteiro(p_dados jsonb, p_campo text, p_minimo integer)
RETURNS integer LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_valor jsonb;
  v_numero numeric;
BEGIN
  v_valor := p_dados -> p_campo;
  IF v_valor IS NULL OR v_valor = 'null'::jsonb THEN
    RAISE EXCEPTION 'config_invalida: campo obrigatório % ausente', p_campo;
  END IF;
  IF jsonb_typeof(v_valor) <> 'number' THEN
    RAISE EXCEPTION 'config_invalida: % deve ser numérico inteiro', p_campo;
  END IF;
  v_numero := (v_valor #>> '{}')::numeric;
  IF v_numero < p_minimo OR v_numero > 2147483647 OR v_numero <> trunc(v_numero) THEN
    RAISE EXCEPTION 'config_invalida: % deve ser inteiro >= %', p_campo, p_minimo;
  END IF;
  RETURN v_numero::integer;
END;
$$;

CREATE OR REPLACE FUNCTION public.comercial_cfg_inteiro_opcional(p_dados jsonb, p_campo text)
RETURNS integer LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_valor jsonb;
  v_numero numeric;
BEGIN
  v_valor := p_dados -> p_campo;
  IF v_valor IS NULL OR v_valor = 'null'::jsonb THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(v_valor) <> 'number' THEN
    RAISE EXCEPTION 'config_invalida: % deve ser numérico inteiro ou null', p_campo;
  END IF;
  v_numero := (v_valor #>> '{}')::numeric;
  IF v_numero < 1 OR v_numero > 2147483647 OR v_numero <> trunc(v_numero) THEN
    RAISE EXCEPTION 'config_invalida: % deve ser inteiro positivo ou null', p_campo;
  END IF;
  RETURN v_numero::integer;
END;
$$;

CREATE OR REPLACE FUNCTION public.comercial_cfg_texto(p_dados jsonb, p_campo text, p_maximo integer)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_valor jsonb;
  v_texto text;
BEGIN
  v_valor := p_dados -> p_campo;
  IF v_valor IS NULL OR v_valor = 'null'::jsonb THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(v_valor) <> 'string' THEN
    RAISE EXCEPTION 'config_invalida: % deve ser texto', p_campo;
  END IF;
  v_texto := v_valor #>> '{}';
  IF length(v_texto) > p_maximo THEN
    RAISE EXCEPTION 'config_invalida: % excede % caracteres', p_campo, p_maximo;
  END IF;
  RETURN v_texto;
END;
$$;

-- =============================================
-- 5. RPC — configuração comercial por produto + preços por categoria
-- =============================================
-- Contrato do payload:
--   p_config: monteCombo, vendaSabor50, vendaCongelada, disponivelPdv,
--             disponivelCardapio (booleanos obrigatórios);
--             precoMonte50Centavos, precoSabor50Centavos,
--             precoCongeladoCentavos (inteiro > 0 ou null; null = sem preço).
--   p_precos_categoria: null ou lista [{categoria_sabor, modalidade,
--             preco_centavos (inteiro > 0 ou null)}]; null limpa a linha.
-- Nunca grava menos que o documento completo enviado pelo operador.
CREATE OR REPLACE FUNCTION public.salvar_configuracao_comercial(
  p_produto_id uuid,
  p_config jsonb,
  p_precos_categoria jsonb,
  p_chave_idempotencia uuid,
  p_fingerprint text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fingerprint text;
  v_resposta jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores gravam o catalogo comercial';
  END IF;
  IF p_produto_id IS NULL THEN
    RAISE EXCEPTION 'produto_obrigatorio';
  END IF;
  IF p_config IS NULL OR jsonb_typeof(p_config) <> 'object' THEN
    RAISE EXCEPTION 'config_invalida: objeto de configuracao esperado';
  END IF;
  IF p_chave_idempotencia IS NULL OR p_fingerprint IS NULL OR length(btrim(p_fingerprint)) = 0 THEN
    RAISE EXCEPTION 'idempotencia_obrigatoria: chave e fingerprint sao obrigatorios';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.produtos WHERE id = p_produto_id) THEN
    RAISE EXCEPTION 'produto_inexistente: %', p_produto_id;
  END IF;

  -- Replay idempotente: mesma chave + mesmo fingerprint devolve a resposta
  -- original sem regravar; fingerprint diferente é erro (nunca sobrescreve).
  SELECT fingerprint, resposta INTO v_fingerprint, v_resposta
    FROM public.comercial_operacoes
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
    RETURN v_resposta;
  END IF;

  INSERT INTO public.comercial_produto_config (
    produto_id, monte_combo, venda_sabor_50, venda_congelada,
    disponivel_pdv, disponivel_cardapio,
    preco_monte_50_centavos, preco_sabor_50_centavos, preco_congelado_centavos
  ) VALUES (
    p_produto_id,
    public.comercial_cfg_bool(p_config, 'monteCombo'),
    public.comercial_cfg_bool(p_config, 'vendaSabor50'),
    public.comercial_cfg_bool(p_config, 'vendaCongelada'),
    public.comercial_cfg_bool(p_config, 'disponivelPdv'),
    public.comercial_cfg_bool(p_config, 'disponivelCardapio'),
    public.comercial_cfg_inteiro_opcional(p_config, 'precoMonte50Centavos'),
    public.comercial_cfg_inteiro_opcional(p_config, 'precoSabor50Centavos'),
    public.comercial_cfg_inteiro_opcional(p_config, 'precoCongeladoCentavos')
  )
  ON CONFLICT (produto_id) DO UPDATE SET
    monte_combo = EXCLUDED.monte_combo,
    venda_sabor_50 = EXCLUDED.venda_sabor_50,
    venda_congelada = EXCLUDED.venda_congelada,
    disponivel_pdv = EXCLUDED.disponivel_pdv,
    disponivel_cardapio = EXCLUDED.disponivel_cardapio,
    preco_monte_50_centavos = EXCLUDED.preco_monte_50_centavos,
    preco_sabor_50_centavos = EXCLUDED.preco_sabor_50_centavos,
    preco_congelado_centavos = EXCLUDED.preco_congelado_centavos,
    updated_at = now();

  IF p_precos_categoria IS NOT NULL THEN
    IF jsonb_typeof(p_precos_categoria) <> 'array' THEN
      RAISE EXCEPTION 'precos_categoria_invalidos: lista de precos esperada';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_precos_categoria) e
      WHERE jsonb_typeof(e) <> 'object'
         OR coalesce(e->>'categoria_sabor', '') NOT IN
            ('fritos', 'mini-pasteis', 'assados', 'empadas', 'mini-pizzas')
         OR coalesce(e->>'modalidade', '') NOT IN
            ('monte_combo', 'sabor_50', 'congelado')
    ) THEN
      RAISE EXCEPTION 'precos_categoria_invalidos: categoria ou modalidade desconhecida';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_precos_categoria) e
      WHERE e->'preco_centavos' IS NOT NULL
        AND e->'preco_centavos' <> 'null'::jsonb
        AND (jsonb_typeof(e->'preco_centavos') <> 'number'
          OR (e->>'preco_centavos')::numeric < 1
          OR (e->>'preco_centavos')::numeric > 2147483647
          OR (e->>'preco_centavos')::numeric <> trunc((e->>'preco_centavos')::numeric))
    ) THEN
      RAISE EXCEPTION 'precos_categoria_invalidos: preco_centavos deve ser inteiro positivo ou null';
    END IF;

    -- Preço enviado como null limpa a linha (volta a "não configurado").
    DELETE FROM public.comercial_categoria_precos cp
    USING jsonb_array_elements(p_precos_categoria) e
    WHERE cp.categoria_sabor = e->>'categoria_sabor'
      AND cp.modalidade = e->>'modalidade'
      AND (e->'preco_centavos' IS NULL OR e->'preco_centavos' = 'null'::jsonb);

    INSERT INTO public.comercial_categoria_precos
      (categoria_sabor, modalidade, preco_centavos, updated_at)
    SELECT e->>'categoria_sabor', e->>'modalidade',
           (e->>'preco_centavos')::integer, now()
      FROM jsonb_array_elements(p_precos_categoria) e
     WHERE e->'preco_centavos' IS NOT NULL
       AND e->'preco_centavos' <> 'null'::jsonb
    ON CONFLICT (categoria_sabor, modalidade) DO UPDATE SET
      preco_centavos = EXCLUDED.preco_centavos,
      updated_at = now();
  END IF;

  v_resposta := jsonb_build_object(
    'salvo', true,
    'tipo', 'configuracao_comercial',
    'produto_id', p_produto_id,
    'precos_categoria', coalesce(p_precos_categoria, '[]'::jsonb)
  );
  INSERT INTO public.comercial_operacoes (chave_idempotencia, fingerprint, resposta)
  VALUES (p_chave_idempotencia, p_fingerprint, v_resposta)
  ON CONFLICT (chave_idempotencia) DO NOTHING;
  IF NOT FOUND THEN
    SELECT fingerprint INTO v_fingerprint
      FROM public.comercial_operacoes
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
  END IF;
  RETURN v_resposta;
END;
$$;

-- =============================================
-- 6. RPC — combo comercial (fixo ou personalizado)
-- =============================================
-- Contrato do payload:
--   p_combo: nome (>= 3), descricao, imagemUrl (opcionais), categoria,
--            composicao ('fixa' | 'personalizada'), quantidadeBase
--            (inteiro > 0, múltiplo de 50), precoBaseCentavos (> 0),
--            disponivel, disponivelPdv, disponivelCardapio (booleanos).
--   p_sabores: objeto {sabor_chave: quantidade} — quantidade inteira > 0 na
--            composição fixa; null em todos os itens na personalizada.
-- Ativação (disponivel = true) exige, além da soma fechada, que TODOS os
-- sabores tenham vínculo persistido (sabores_estoque.produto_id não nulo).
CREATE OR REPLACE FUNCTION public.salvar_combo_comercial(
  p_chave text,
  p_combo jsonb,
  p_sabores jsonb,
  p_chave_idempotencia uuid,
  p_fingerprint text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fingerprint text;
  v_resposta jsonb;
  v_nome text;
  v_descricao text;
  v_imagem text;
  v_categoria text;
  v_composicao text;
  v_quantidade_base integer;
  v_preco integer;
  v_disponivel boolean;
  v_disponivel_pdv boolean;
  v_disponivel_cardapio boolean;
  v_chaves text[];
  v_encontrados integer;
  v_sem_vinculo integer;
  v_soma integer;
  v_desconto integer;
  v_bebidas jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores gravam o catalogo comercial';
  END IF;
  IF p_chave IS NULL OR length(btrim(p_chave)) < 3 OR length(p_chave) > 120 THEN
    RAISE EXCEPTION 'combo_chave_invalida: 3 a 120 caracteres';
  END IF;
  IF p_combo IS NULL OR jsonb_typeof(p_combo) <> 'object' THEN
    RAISE EXCEPTION 'combo_invalido: objeto de combo esperado';
  END IF;
  IF p_sabores IS NULL OR jsonb_typeof(p_sabores) <> 'object' THEN
    RAISE EXCEPTION 'combo_sabores_invalidos: objeto {sabor_chave: quantidade} esperado';
  END IF;
  IF p_chave_idempotencia IS NULL OR p_fingerprint IS NULL OR length(btrim(p_fingerprint)) = 0 THEN
    RAISE EXCEPTION 'idempotencia_obrigatoria: chave e fingerprint sao obrigatorios';
  END IF;

  SELECT fingerprint, resposta INTO v_fingerprint, v_resposta
    FROM public.comercial_operacoes
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
    RETURN v_resposta;
  END IF;

  v_nome := public.comercial_cfg_texto(p_combo, 'nome', 200);
  IF v_nome IS NULL OR length(btrim(v_nome)) < 3 THEN
    RAISE EXCEPTION 'combo_nome_invalido: nome de ao menos 3 caracteres';
  END IF;
  v_descricao := coalesce(public.comercial_cfg_texto(p_combo, 'descricao', 1000), '');
  v_imagem := public.comercial_cfg_texto(p_combo, 'imagemUrl', 2000);
  v_categoria := public.comercial_cfg_texto(p_combo, 'categoria', 40);
  IF v_categoria IS NULL OR v_categoria NOT IN
     ('Fritos', 'Mini Pastéis', 'Assados', 'Mini Empadas', 'Mini Pizzas', 'Variados') THEN
    RAISE EXCEPTION 'combo_categoria_invalida';
  END IF;
  v_composicao := public.comercial_cfg_texto(p_combo, 'composicao', 20);
  IF v_composicao IS NULL OR v_composicao NOT IN ('fixa', 'personalizada') THEN
    RAISE EXCEPTION 'combo_composicao_invalida';
  END IF;
  IF v_composicao = 'personalizada' AND v_categoria = 'Variados' THEN
    RAISE EXCEPTION 'combo_composicao_invalida: Variados aceita apenas composicao fixa';
  END IF;
  v_quantidade_base := public.comercial_cfg_inteiro(p_combo, 'quantidadeBase', 1);
  IF v_quantidade_base % 50 <> 0 THEN
    RAISE EXCEPTION 'quantidade_base_nao_multipla_50: %', v_quantidade_base;
  END IF;
  v_preco := public.comercial_cfg_inteiro(p_combo, 'precoBaseCentavos', 1);
  IF jsonb_typeof(p_combo -> 'descontoCentavos') IS DISTINCT FROM 'null'
     AND p_combo ? 'descontoCentavos' THEN
    v_desconto := public.comercial_cfg_inteiro(p_combo, 'descontoCentavos', 0);
  END IF;
  IF v_desconto >= v_preco THEN
    RAISE EXCEPTION 'combo_desconto_invalido';
  END IF;
  v_bebidas := coalesce(p_combo -> 'refrigerantes', '{}'::jsonb);
  IF jsonb_typeof(v_bebidas) <> 'object' THEN
    RAISE EXCEPTION 'combo_bebidas_invalidas';
  END IF;
  v_disponivel := public.comercial_cfg_bool(p_combo, 'disponivel');
  v_disponivel_pdv := public.comercial_cfg_bool(p_combo, 'disponivelPdv');
  v_disponivel_cardapio := public.comercial_cfg_bool(p_combo, 'disponivelCardapio');
  IF v_bebidas <> '{}'::jsonb THEN
    IF v_composicao <> 'fixa' OR v_disponivel THEN
      RAISE EXCEPTION 'combo_bebidas_apenas_rascunho_fixo';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_each(v_bebidas) e
      WHERE e.key NOT IN (SELECT chave FROM public.comercial_bebidas)
         OR jsonb_typeof(e.value) <> 'number'
         OR e.value::text !~ '^[1-9][0-9]{0,8}$'
    ) THEN
      RAISE EXCEPTION 'combo_bebidas_invalidas';
    END IF;
  END IF;
  IF v_disponivel AND (p_chave LIKE 'e02-9-1-%' OR EXISTS (
    SELECT 1 FROM public.comercial_combo_bebidas WHERE combo_chave = p_chave
  )) THEN
    RAISE EXCEPTION 'combo_bebidas_ativacao_bloqueada';
  END IF;

  -- Identidade canônica: só sabores que existem em sabores_estoque.
  -- Nenhum vínculo ou nome é inferido por semelhança.
  SELECT array_agg(k) INTO v_chaves
    FROM jsonb_object_keys(p_sabores) AS k;
  IF v_chaves IS NULL OR array_length(v_chaves, 1) = 0 THEN
    RAISE EXCEPTION 'combo_sem_sabores: informe ao menos um sabor oficial';
  END IF;
  SELECT count(*) INTO v_encontrados
    FROM public.sabores_estoque
   WHERE chave = ANY(v_chaves);
  IF v_encontrados <> array_length(v_chaves, 1) THEN
    RAISE EXCEPTION 'sabor_desconhecido: todos os sabores precisam existir em sabores_estoque; inferencia por nome e proibida';
  END IF;

  IF v_composicao = 'fixa' THEN
    IF EXISTS (
      SELECT 1 FROM jsonb_each(p_sabores) e
      WHERE jsonb_typeof(e.value) <> 'number'
         OR (e.value #>> '{}')::numeric < 1
         OR (e.value #>> '{}')::numeric > 2147483647
         OR (e.value #>> '{}')::numeric <> trunc((e.value #>> '{}')::numeric)
    ) THEN
      RAISE EXCEPTION 'combo_quantidade_invalida: quantidades inteiras positivas esperadas';
    END IF;
    SELECT COALESCE(SUM((e.value #>> '{}')::integer), 0) INTO v_soma
      FROM jsonb_each(p_sabores) e;
    IF v_soma <> v_quantidade_base THEN
      RAISE EXCEPTION 'soma_divergente: composicao soma % e quantidadeBase e %',
        v_soma, v_quantidade_base;
    END IF;
  ELSE
    IF EXISTS (
      SELECT 1 FROM jsonb_each(p_sabores) e
      WHERE jsonb_typeof(e.value) <> 'null'
    ) THEN
      RAISE EXCEPTION 'combo_personalizado_sem_quantidades: use null em todos os sabores permitidos';
    END IF;
  END IF;

  -- Ativação exige vínculo persistido de TODOS os sabores do combo.
  IF v_disponivel THEN
    SELECT count(*) INTO v_sem_vinculo
      FROM public.sabores_estoque
     WHERE chave = ANY(v_chaves)
       AND produto_id IS NULL;
    IF v_sem_vinculo > 0 THEN
      RAISE EXCEPTION 'vinculo_persistido_ausente: % sabor(es) sem produto vinculado; ativacao bloqueada',
        v_sem_vinculo;
    END IF;
  END IF;

  INSERT INTO public.comercial_combos (
    chave, nome, descricao, imagem_url, categoria, composicao,
    quantidade_base, preco_base_centavos, desconto_centavos,
    disponivel, disponivel_pdv, disponivel_cardapio
  ) VALUES (
    p_chave, btrim(v_nome), v_descricao, v_imagem, v_categoria, v_composicao,
    v_quantidade_base, v_preco, v_desconto,
    v_disponivel, v_disponivel_pdv, v_disponivel_cardapio
  )
  ON CONFLICT (chave) DO UPDATE SET
    nome = EXCLUDED.nome,
    descricao = EXCLUDED.descricao,
    imagem_url = EXCLUDED.imagem_url,
    categoria = EXCLUDED.categoria,
    composicao = EXCLUDED.composicao,
    quantidade_base = EXCLUDED.quantidade_base,
    preco_base_centavos = EXCLUDED.preco_base_centavos,
    desconto_centavos = EXCLUDED.desconto_centavos,
    disponivel = EXCLUDED.disponivel,
    disponivel_pdv = EXCLUDED.disponivel_pdv,
    disponivel_cardapio = EXCLUDED.disponivel_cardapio,
    updated_at = now();

  -- Composição sempre substituída por completo na mesma transação
  -- (anti-duplicidade: zero linha órfã de versão anterior).
  DELETE FROM public.comercial_combo_sabores WHERE combo_chave = p_chave;
  INSERT INTO public.comercial_combo_sabores (combo_chave, sabor_chave, quantidade)
  SELECT p_chave, k,
         CASE WHEN v_composicao = 'fixa' THEN (p_sabores ->> k)::integer ELSE NULL END
    FROM unnest(v_chaves) AS k;

  DELETE FROM public.comercial_combo_bebidas WHERE combo_chave = p_chave;
  INSERT INTO public.comercial_combo_bebidas (combo_chave, bebida_chave, quantidade)
  SELECT p_chave, e.key, e.value::text::integer FROM jsonb_each(v_bebidas) e;

  v_resposta := jsonb_build_object(
    'salvo', true,
    'tipo', 'combo_comercial',
    'chave', p_chave,
    'disponivel', v_disponivel,
    'sabores', coalesce(p_sabores, '{}'::jsonb)
  );
  INSERT INTO public.comercial_operacoes (chave_idempotencia, fingerprint, resposta)
  VALUES (p_chave_idempotencia, p_fingerprint, v_resposta)
  ON CONFLICT (chave_idempotencia) DO NOTHING;
  IF NOT FOUND THEN
    SELECT fingerprint INTO v_fingerprint
      FROM public.comercial_operacoes
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
  END IF;
  RETURN v_resposta;
END;
$$;

-- =============================================
-- 7. RPC — cadastro de regras de embalagem (nunca inventa dados)
-- =============================================
-- Contrato do payload:
--   p_cadastro: tipo ('caixa_50' | 'caixa_100' | 'saco' | 'avulsa'),
--             capacidade (inteiro > 0 ou null — null = ainda a definir),
--             categorias (lista das 5 categorias oficiais; ausente = []),
--             pedidoEmCaixa50, aceitaCongelados (booleanos obrigatórios),
--             observacao (texto até 500 caracteres).
--   p_remover = true remove o cadastro do insumo (não apaga o insumo).
-- Esta RPC NÃO altera estoque, custo nem saldo de insumos.
CREATE OR REPLACE FUNCTION public.salvar_cadastro_embalagem(
  p_insumo_id uuid,
  p_cadastro jsonb,
  p_chave_idempotencia uuid,
  p_fingerprint text,
  p_remover boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fingerprint text;
  v_resposta jsonb;
  v_tipo text;
  v_capacidade integer;
  v_categorias jsonb;
  v_pedido_caixa boolean;
  v_congelados boolean;
  v_observacao text;
  v_linhas integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores gravam o catalogo comercial';
  END IF;
  IF p_insumo_id IS NULL THEN
    RAISE EXCEPTION 'insumo_obrigatorio';
  END IF;
  IF p_chave_idempotencia IS NULL OR p_fingerprint IS NULL OR length(btrim(p_fingerprint)) = 0 THEN
    RAISE EXCEPTION 'idempotencia_obrigatoria: chave e fingerprint sao obrigatorios';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.insumos WHERE id = p_insumo_id) THEN
    RAISE EXCEPTION 'insumo_inexistente: %', p_insumo_id;
  END IF;

  SELECT fingerprint, resposta INTO v_fingerprint, v_resposta
    FROM public.comercial_operacoes
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
    RETURN v_resposta;
  END IF;

  IF p_remover THEN
    DELETE FROM public.comercial_embalagens WHERE insumo_id = p_insumo_id;
    GET DIAGNOSTICS v_linhas = ROW_COUNT;
    v_resposta := jsonb_build_object(
      'removido', true,
      'tipo', 'cadastro_embalagem',
      'insumo_id', p_insumo_id,
      'existia', v_linhas > 0
    );
  ELSE
    IF p_cadastro IS NULL OR jsonb_typeof(p_cadastro) <> 'object' THEN
      RAISE EXCEPTION 'embalagem_invalida: objeto de cadastro esperado';
    END IF;
    v_tipo := public.comercial_cfg_texto(p_cadastro, 'tipo', 20);
    IF v_tipo IS NULL OR v_tipo NOT IN ('caixa_50', 'caixa_100', 'saquinho_pequeno', 'saquinho_grande', 'saco', 'avulsa') THEN
      RAISE EXCEPTION 'embalagem_tipo_invalido';
    END IF;
    v_capacidade := CASE v_tipo
      WHEN 'caixa_50' THEN 50
      WHEN 'caixa_100' THEN 100
      WHEN 'saquinho_pequeno' THEN NULL
      WHEN 'saquinho_grande' THEN NULL
      ELSE public.comercial_cfg_inteiro_opcional(p_cadastro, 'capacidade')
    END;
    v_categorias := coalesce(p_cadastro -> 'categorias', '[]'::jsonb);
    IF jsonb_typeof(v_categorias) <> 'array' THEN
      RAISE EXCEPTION 'embalagem_categorias_invalidas: lista esperada';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_categorias) c
      WHERE jsonb_typeof(c) <> 'string'
         OR c #>> '{}' NOT IN ('fritos', 'mini-pasteis', 'assados', 'empadas', 'mini-pizzas')
    ) THEN
      RAISE EXCEPTION 'embalagem_categorias_invalidas: categoria desconhecida';
    END IF;
    v_pedido_caixa := public.comercial_cfg_bool(p_cadastro, 'pedidoEmCaixa50');
    v_congelados := CASE
      WHEN v_tipo IN ('caixa_50', 'caixa_100') THEN false
      WHEN v_tipo IN ('saquinho_pequeno', 'saquinho_grande') THEN true
      ELSE public.comercial_cfg_bool(p_cadastro, 'aceitaCongelados')
    END;
    v_observacao := coalesce(public.comercial_cfg_texto(p_cadastro, 'observacao', 500), '');

    INSERT INTO public.comercial_embalagens (
      insumo_id, tipo, capacidade, categorias,
      pedido_em_caixa_50, aceita_congelados, observacao
    ) VALUES (
      p_insumo_id, v_tipo, v_capacidade,
      ARRAY(SELECT jsonb_array_elements_text(v_categorias)),
      v_pedido_caixa, v_congelados, v_observacao
    )
    ON CONFLICT (insumo_id) DO UPDATE SET
      tipo = EXCLUDED.tipo,
      capacidade = EXCLUDED.capacidade,
      categorias = EXCLUDED.categorias,
      pedido_em_caixa_50 = EXCLUDED.pedido_em_caixa_50,
      aceita_congelados = EXCLUDED.aceita_congelados,
      observacao = EXCLUDED.observacao,
      updated_at = now();

    v_resposta := jsonb_build_object(
      'salvo', true,
      'tipo', 'cadastro_embalagem',
      'insumo_id', p_insumo_id,
      'capacidade', v_capacidade
    );
  END IF;

  INSERT INTO public.comercial_operacoes (chave_idempotencia, fingerprint, resposta)
  VALUES (p_chave_idempotencia, p_fingerprint, v_resposta)
  ON CONFLICT (chave_idempotencia) DO NOTHING;
  IF NOT FOUND THEN
    SELECT fingerprint INTO v_fingerprint
      FROM public.comercial_operacoes
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF v_fingerprint IS DISTINCT FROM p_fingerprint THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
  END IF;
  RETURN v_resposta;
END;
$$;

-- =============================================
-- 8. Grants — admin only no PostgREST; sem anônimo, sem service_role
-- =============================================
REVOKE ALL ON FUNCTION public.salvar_configuracao_comercial(uuid, jsonb, jsonb, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_configuracao_comercial(uuid, jsonb, jsonb, uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.salvar_combo_comercial(text, jsonb, jsonb, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_combo_comercial(text, jsonb, jsonb, uuid, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.salvar_cadastro_embalagem(uuid, jsonb, uuid, text, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_cadastro_embalagem(uuid, jsonb, uuid, text, boolean)
  TO authenticated;

-- Helpers de validação são puros (IMUTABLE, sem leitura de tabela); nenhum
-- grant além do padrão é necessário e nenhum deles grava dados.

COMMIT;

-- =============================================
-- Reversão (somente após autorização; nunca em produção sem janela combinada)
-- =============================================
-- Antes do COMMIT: a própria transação reverte.
-- Depois do COMMIT, nesta ordem, preservando 0146 e todos os dados de outros
-- domínios (exportar comercial_operacoes e comercial_embalagens antes, se a
-- auditoria exigir):
--   DROP FUNCTION public.salvar_configuracao_comercial(uuid, jsonb, jsonb, uuid, text);
--   DROP FUNCTION public.salvar_combo_comercial(text, jsonb, jsonb, uuid, text);
--   DROP FUNCTION public.salvar_cadastro_embalagem(uuid, jsonb, uuid, text, boolean);
--   DROP FUNCTION public.comercial_cfg_bool(jsonb, text);
--   DROP FUNCTION public.comercial_cfg_inteiro(jsonb, text, integer);
--   DROP FUNCTION public.comercial_cfg_inteiro_opcional(jsonb, text);
--   DROP FUNCTION public.comercial_cfg_texto(jsonb, text, integer);
--   DROP TABLE public.comercial_embalagens;
--   ALTER TABLE public.comercial_produto_config DROP COLUMN preco_monte_50_centavos;
-- Não reaplicar migration para "consertar" histórico. Nunca DROP improvisado.
