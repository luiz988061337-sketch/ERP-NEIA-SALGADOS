-- Ensaio LOCAL da minuta 0147 — cluster descartável; nada remoto.
-- Cobre: admin only, SECURITY DEFINER + search_path, idempotência por chave e
-- fingerprint, falha fechada em payload parcial, preços inteiros positivos,
-- combos com soma fechada e vínculo persistido na ativação, embalagem sem
-- capacidade inventada e grants/RLS.
\set ON_ERROR_STOP on

CREATE OR REPLACE FUNCTION public.test_assert(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'ASSERT: %', p_mensagem;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.test_respostas (
  id text PRIMARY KEY,
  resposta jsonb NOT NULL
);

-- =============================================
-- Fixtures (inserções diretas de ensaio; sem auth)
-- =============================================
INSERT INTO public.test_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin');
INSERT INTO public.produtos (id, nome, preco) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Produto Ensaio A', 100),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Produto Ensaio B', 100);
INSERT INTO public.sabores_estoque (chave, categoria, nome, ordem, produto_id) VALUES
  ('coxinha-frango', 'fritos', 'Coxinha de frango', 1, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  ('kibe', 'fritos', 'Kibe', 2, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  ('bolinha-queijo', 'fritos', 'Bolinha de queijo', 3, NULL);
INSERT INTO public.insumos (id, nome, estoque_atual) VALUES
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Caixa de 50', 7);

-- =============================================
-- 01 · não-admin é barrado nas três RPCs
-- =============================================
DO $$
DECLARE
  v_admin text := '11111111-1111-1111-1111-111111111111';
  v_intruso text := '22222222-2222-2222-2222-222222222222';
  v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', v_intruso, false);
  BEGIN
    PERFORM public.salvar_configuracao_comercial(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "disponivelCardapio": true, "precoMonte50Centavos": null, "precoSabor50Centavos": null, "precoCongeladoCentavos": null}'::jsonb,
      NULL, 'e0000001-0000-0000-0000-000000000001', 'fp-01');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sem_permissao%', 'config: não-admin barrado');

  v_erro := '';
  BEGIN
    PERFORM public.salvar_combo_comercial(
      'combo-nao-admin',
      '{"nome": "Combo Ensaio", "descricao": "", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": false, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"coxinha-frango": 50}'::jsonb, 'e0000002-0000-0000-0000-000000000002', 'fp-02');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sem_permissao%', 'combo: não-admin barrado');

  v_erro := '';
  BEGIN
    PERFORM public.salvar_cadastro_embalagem(
      'cccccccc-cccc-cccc-cccc-cccccccccccc',
      '{"tipo": "caixa_50", "capacidade": null, "categorias": [], "pedidoEmCaixa50": true, "aceitaCongelados": true, "observacao": ""}'::jsonb,
      'e0000003-0000-0000-0000-000000000003', 'fp-03');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sem_permissao%', 'embalagem: não-admin barrado');
END;
$$;

-- =============================================
-- 02 · config: grava modalidades, exceções e preços por categoria
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_preco integer;
  v_precos jsonb;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_configuracao_comercial(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "disponivelCardapio": true, "precoMonte50Centavos": 4250, "precoSabor50Centavos": 4250, "precoCongeladoCentavos": null}'::jsonb,
    '[{"categoria_sabor": "fritos", "modalidade": "monte_combo", "preco_centavos": 4250}, {"categoria_sabor": "fritos", "modalidade": "sabor_50", "preco_centavos": 4250}]'::jsonb,
    'e0000010-0000-0000-0000-000000000010', 'fp-10');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'config: resposta salvo=true');
  INSERT INTO public.test_respostas (id, resposta) VALUES ('config-02', v_resp);

  SELECT preco_monte_50_centavos INTO v_preco
    FROM public.comercial_produto_config
   WHERE produto_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  PERFORM public.test_assert(v_preco = 4250, 'config: exceção de preço gravada em centavos');

  SELECT jsonb_agg(jsonb_build_object('c', categoria_sabor, 'm', modalidade, 'p', preco_centavos))
    INTO v_precos
    FROM public.comercial_categoria_precos
   WHERE categoria_sabor = 'fritos';
  PERFORM public.test_assert(
    v_precos = '[{"c": "fritos", "m": "monte_combo", "p": 4250}, {"c": "fritos", "m": "sabor_50", "p": 4250}]'::jsonb
      OR v_precos = '[{"c": "fritos", "m": "sabor_50", "p": 4250}, {"c": "fritos", "m": "monte_combo", "p": 4250}]'::jsonb,
    'config: preços por categoria gravados');
END;
$$;

-- =============================================
-- 03 · config: replay idempotente devolve a resposta original sem regravar
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_original jsonb;
  v_preco integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_configuracao_comercial(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '{"monteCombo": false, "vendaSabor50": false, "vendaCongelada": true, "disponivelPdv": false, "disponivelCardapio": false, "precoMonte50Centavos": 9999, "precoSabor50Centavos": 9999, "precoCongeladoCentavos": 9999}'::jsonb,
    NULL,
    'e0000010-0000-0000-0000-000000000010', 'fp-10');
  SELECT resposta INTO v_original FROM public.test_respostas WHERE id = 'config-02';
  PERFORM public.test_assert(v_resp = v_original, 'config: replay devolve a resposta original');

  SELECT preco_monte_50_centavos INTO v_preco
    FROM public.comercial_produto_config
   WHERE produto_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  PERFORM public.test_assert(v_preco = 4250, 'config: replay não regravou (payload 9999 ignorado)');
END;
$$;

-- =============================================
-- 04 · config: fingerprint divergente na mesma chave é recusado
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.salvar_configuracao_comercial(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "disponivelCardapio": true, "precoMonte50Centavos": null, "precoSabor50Centavos": null, "precoCongeladoCentavos": null}'::jsonb,
      NULL,
      'e0000010-0000-0000-0000-000000000010', 'fp-DIFERENTE');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%idempotencia_divergente%', 'config: fingerprint divergente recusado');
END;
$$;

-- =============================================
-- 05 · config: payload parcial falha fechado e nada é gravado
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    -- sem disponivelCardapio (booleano obrigatório ausente)
    PERFORM public.salvar_configuracao_comercial(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "precoMonte50Centavos": null, "precoSabor50Centavos": null, "precoCongeladoCentavos": null}'::jsonb,
      NULL,
      'e0000011-0000-0000-0000-000000000011', 'fp-11');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%config_invalida%', 'config: payload parcial recusado');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_produto_config
                 WHERE produto_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
    'config: payload parcial não gravou nada');
END;
$$;

-- =============================================
-- 06 · config: preço zero/negativo é recusado (nada vira preço inválido)
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.salvar_configuracao_comercial(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "disponivelCardapio": true, "precoMonte50Centavos": 0, "precoSabor50Centavos": null, "precoCongeladoCentavos": null}'::jsonb,
      NULL,
      'e0000012-0000-0000-0000-000000000012', 'fp-12');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%config_invalida%', 'config: preço zero recusado');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_produto_config
                 WHERE produto_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
    'config: preço inválido não gravou nada');
END;
$$;

-- =============================================
-- 07 · config: preço por categoria em null limpa só a linha enviada
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_monte integer;
  v_sabor integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_configuracao_comercial(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '{"monteCombo": true, "vendaSabor50": true, "vendaCongelada": false, "disponivelPdv": true, "disponivelCardapio": true, "precoMonte50Centavos": 4250, "precoSabor50Centavos": 4250, "precoCongeladoCentavos": null}'::jsonb,
    '[{"categoria_sabor": "fritos", "modalidade": "monte_combo", "preco_centavos": null}]'::jsonb,
    'e0000013-0000-0000-0000-000000000013', 'fp-13');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'config: limpeza de preço aceita');

  SELECT preco_centavos INTO v_monte
    FROM public.comercial_categoria_precos
   WHERE categoria_sabor = 'fritos' AND modalidade = 'monte_combo';
  SELECT preco_centavos INTO v_sabor
    FROM public.comercial_categoria_precos
   WHERE categoria_sabor = 'fritos' AND modalidade = 'sabor_50';
  PERFORM public.test_assert(v_monte IS NULL, 'config: null removeu a linha monte_combo');
  PERFORM public.test_assert(v_sabor = 4250, 'config: linha sabor_50 não enviada permaneceu');
END;
$$;

-- =============================================
-- 08 · combo: soma divergente é recusada e nada é gravado
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.salvar_combo_comercial(
      'soma-errada',
      '{"nome": "Combo Soma Errada", "descricao": "", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": false, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"coxinha-frango": 30, "kibe": 25}'::jsonb,
      'e0000020-0000-0000-0000-000000000020', 'fp-20');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%soma_divergente%', 'combo: soma 55 ≠ 50 recusada');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_combos WHERE chave = 'soma-errada'),
    'combo: soma divergente não gravou o combo');
END;
$$;

-- =============================================
-- 09 · combo: sabor fora de sabores_estoque é recusado (sem inferência)
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.salvar_combo_comercial(
      'sabor-fantasma',
      '{"nome": "Combo Fantasma", "descricao": "", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": false, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"nao-existe": 50}'::jsonb,
      'e0000021-0000-0000-0000-000000000021', 'fp-21');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sabor_desconhecido%', 'combo: sabor fora do catálogo recusado');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_combos WHERE chave = 'sabor-fantasma'),
    'combo: sabor desconhecido não gravou nada');
END;
$$;

-- =============================================
-- 10 · combo: ativação sem vínculo persistido é bloqueada
-- =============================================
DO $$
DECLARE v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.salvar_combo_comercial(
      'sem-vinculo',
      '{"nome": "Combo Sem Vínculo", "descricao": "", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": true, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"bolinha-queijo": 50}'::jsonb,
      'e0000022-0000-0000-0000-000000000022', 'fp-22');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%vinculo_persistido_ausente%', 'combo: ativação sem vínculo bloqueada');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_combos WHERE chave = 'sem-vinculo'),
    'combo: ativação bloqueada não gravou nada');
END;
$$;

-- =============================================
-- 11 · combo: fixa válida com vínculos persistidos grava combo + composição
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_qtd integer;
  v_sabores integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_combo_comercial(
    'clasico-ensaio',
    '{"nome": "Clássico Ensaio", "descricao": "Ensaio local", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": true, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
    '{"coxinha-frango": 30, "kibe": 20}'::jsonb,
    'e0000023-0000-0000-0000-000000000023', 'fp-23');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'combo: fixa válida aceita');
  PERFORM public.test_assert(v_resp ->> 'disponivel' = 'true', 'combo: ativação com vínculos aceita');

  SELECT quantidade_base INTO v_qtd FROM public.comercial_combos WHERE chave = 'clasico-ensaio';
  PERFORM public.test_assert(v_qtd = 50, 'combo: base múltipla de 50 gravada');
  SELECT count(*) INTO v_sabores FROM public.comercial_combo_sabores WHERE combo_chave = 'clasico-ensaio';
  PERFORM public.test_assert(v_sabores = 2, 'combo: composição gravada com 2 sabores');
END;
$$;

-- =============================================
-- 12 · combo: regravar substitui a composição (anti-duplicidade)
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_sabores integer;
  v_qtd integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_combo_comercial(
    'clasico-ensaio',
    '{"nome": "Clássico Ensaio", "descricao": "Ensaio local v2", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": true, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
    '{"coxinha-frango": 50}'::jsonb,
    'e0000024-0000-0000-0000-000000000024', 'fp-24');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'combo: regravacao aceita');

  SELECT count(*) INTO v_sabores FROM public.comercial_combo_sabores WHERE combo_chave = 'clasico-ensaio';
  PERFORM public.test_assert(v_sabores = 1, 'combo: composição substituída, sem linha órfã');
  SELECT quantidade INTO v_qtd FROM public.comercial_combo_sabores
   WHERE combo_chave = 'clasico-ensaio' AND sabor_chave = 'coxinha-frango';
  PERFORM public.test_assert(v_qtd = 50, 'combo: nova quantidade gravada');
END;
$$;

-- =============================================
-- 13 · combo: personalizada exige quantidades null e base múltipla de 50
-- =============================================
DO $$
DECLARE
  v_erro text := '';
  v_resp jsonb;
  v_composicao text;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);

  BEGIN
    PERFORM public.salvar_combo_comercial(
      'personalizado-ensaio',
      '{"nome": "Personalizado Ensaio", "descricao": "", "categoria": "Fritos", "composicao": "personalizada", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": false, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"coxinha-frango": 50}'::jsonb,
      'e0000025-0000-0000-0000-000000000025', 'fp-25');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%combo_personalizado_sem_quantidades%', 'combo: personalizada com quantidade recusada');

  v_erro := '';
  BEGIN
    PERFORM public.salvar_combo_comercial(
      'base-45',
      '{"nome": "Base 45", "descricao": "", "categoria": "Fritos", "composicao": "fixa", "quantidadeBase": 45, "precoBaseCentavos": 4250, "disponivel": false, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
      '{"coxinha-frango": 45}'::jsonb,
      'e0000026-0000-0000-0000-000000000026', 'fp-26');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%quantidade_base_nao_multipla_50%', 'combo: base 45 recusada');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_combos WHERE chave = 'base-45'),
    'combo: base inválida não gravou nada');

  v_resp := public.salvar_combo_comercial(
    'personalizado-ensaio',
    '{"nome": "Personalizado Ensaio", "descricao": "", "categoria": "Fritos", "composicao": "personalizada", "quantidadeBase": 50, "precoBaseCentavos": 4250, "disponivel": true, "disponivelPdv": true, "disponivelCardapio": true}'::jsonb,
    '{"coxinha-frango": null, "kibe": null}'::jsonb,
    'e0000027-0000-0000-0000-000000000027', 'fp-27');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'combo: personalizada válida aceita');
  SELECT composicao INTO v_composicao FROM public.comercial_combos WHERE chave = 'personalizado-ensaio';
  PERFORM public.test_assert(v_composicao = 'personalizada', 'combo: personalizada gravada');
END;
$$;

-- =============================================
-- 14 · embalagem: capacidade null não vira número inventado
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_capacidade integer;
  v_estoque numeric;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.salvar_cadastro_embalagem(
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    '{"tipo": "saquinho_pequeno", "capacidade": null, "categorias": ["fritos"], "pedidoEmCaixa50": true, "aceitaCongelados": true, "observacao": "Ensaio"}'::jsonb,
    'e0000030-0000-0000-0000-000000000030', 'fp-30');
  PERFORM public.test_assert(v_resp ->> 'salvo' = 'true', 'embalagem: cadastro aceito');

  SELECT capacidade INTO v_capacidade
    FROM public.comercial_embalagens
   WHERE insumo_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_capacidade IS NULL, 'embalagem: capacidade continua null (não inventada)');

  SELECT estoque_atual INTO v_estoque FROM public.insumos
   WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_estoque = 7, 'embalagem: estoque do insumo intacto');
END;
$$;

-- =============================================
-- 15 · embalagem: categoria desconhecida recusada; remover apaga só a regra
-- =============================================
DO $$
DECLARE
  v_erro text := '';
  v_resp jsonb;
  v_restantes integer;
  v_estoque numeric;
  v_insumo integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);

  BEGIN
    PERFORM public.salvar_cadastro_embalagem(
      'cccccccc-cccc-cccc-cccc-cccccccccccc',
      '{"tipo": "caixa_50", "capacidade": 50, "categorias": ["lanches"], "pedidoEmCaixa50": true, "aceitaCongelados": true, "observacao": ""}'::jsonb,
      'e0000031-0000-0000-0000-000000000031', 'fp-31');
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%embalagem_categorias_invalidas%', 'embalagem: categoria fora do catálogo recusada');

  SELECT count(*) INTO v_restantes FROM public.comercial_embalagens
   WHERE insumo_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_restantes = 1, 'embalagem: cadastro anterior preservado após recusa');

  v_resp := public.salvar_cadastro_embalagem(
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    '{"tipo": "caixa_50", "capacidade": null, "categorias": [], "pedidoEmCaixa50": true, "aceitaCongelados": true, "observacao": ""}'::jsonb,
    'e0000032-0000-0000-0000-000000000032', 'fp-32',
    true);
  PERFORM public.test_assert(v_resp ->> 'removido' = 'true', 'embalagem: remoção aceita');
  PERFORM public.test_assert(v_resp ->> 'existia' = 'true', 'embalagem: remoção reconheceu cadastro existente');

  SELECT count(*) INTO v_restantes FROM public.comercial_embalagens
   WHERE insumo_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_restantes = 0, 'embalagem: regra removida');
  SELECT count(*) INTO v_insumo FROM public.insumos
   WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_insumo = 1, 'embalagem: insumo preservado');
  SELECT estoque_atual INTO v_estoque FROM public.insumos
   WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  PERFORM public.test_assert(v_estoque = 7, 'embalagem: estoque do insumo intacto após remoção');
END;
$$;

-- =============================================
-- 16 · grants: anon sem EXECUTE; authenticated com EXECUTE
-- =============================================
DO $$
BEGIN
  PERFORM public.test_assert(
    NOT has_function_privilege('anon', 'public.salvar_configuracao_comercial(uuid,jsonb,jsonb,uuid,text)', 'EXECUTE'),
    'grant: anon sem EXECUTE na config');
  PERFORM public.test_assert(
    NOT has_function_privilege('anon', 'public.salvar_combo_comercial(text,jsonb,jsonb,uuid,text)', 'EXECUTE'),
    'grant: anon sem EXECUTE no combo');
  PERFORM public.test_assert(
    NOT has_function_privilege('anon', 'public.salvar_cadastro_embalagem(uuid,jsonb,uuid,text,boolean)', 'EXECUTE'),
    'grant: anon sem EXECUTE na embalagem');
  PERFORM public.test_assert(
    has_function_privilege('authenticated', 'public.salvar_configuracao_comercial(uuid,jsonb,jsonb,uuid,text)', 'EXECUTE'),
    'grant: authenticated com EXECUTE na config');
  PERFORM public.test_assert(
    has_function_privilege('authenticated', 'public.salvar_combo_comercial(text,jsonb,jsonb,uuid,text)', 'EXECUTE'),
    'grant: authenticated com EXECUTE no combo');
  PERFORM public.test_assert(
    has_function_privilege('authenticated', 'public.salvar_cadastro_embalagem(uuid,jsonb,uuid,text,boolean)', 'EXECUTE'),
    'grant: authenticated com EXECUTE na embalagem');
END;
$$;

-- =============================================
-- 17 · RLS: comercial_embalagens habilitada e só leitura
-- =============================================
DO $$
DECLARE
  v_rls boolean;
  v_policies integer;
  v_escrita integer;
BEGIN
  SELECT relrowsecurity INTO v_rls
    FROM pg_class WHERE oid = 'public.comercial_embalagens'::regclass;
  PERFORM public.test_assert(v_rls, 'rls: comercial_embalagens com RLS habilitado');

  SELECT count(*) INTO v_policies
    FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'comercial_embalagens';
  PERFORM public.test_assert(v_policies = 1, 'rls: exatamente uma policy (leitura)');

  SELECT count(*) INTO v_escrita
    FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'comercial_embalagens'
     AND cmd <> 'SELECT';
  PERFORM public.test_assert(v_escrita = 0, 'rls: nenhuma policy de escrita');
END;
$$;

-- =============================================
-- 18 · as três RPCs são SECURITY DEFINER com search_path = public
-- =============================================
DO $$
DECLARE
  v_definer boolean;
  v_search text;
BEGIN
  SELECT prosecdef INTO v_definer
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_configuracao_comercial';
  PERFORM public.test_assert(v_definer, 'contrato: config é SECURITY DEFINER');
  SELECT array_to_string(proconfig, ',') INTO v_search
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_configuracao_comercial';
  PERFORM public.test_assert(v_search LIKE '%search_path=public%', 'contrato: config com search_path fixo');

  SELECT prosecdef INTO v_definer
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_combo_comercial';
  PERFORM public.test_assert(v_definer, 'contrato: combo é SECURITY DEFINER');
  SELECT array_to_string(proconfig, ',') INTO v_search
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_combo_comercial';
  PERFORM public.test_assert(v_search LIKE '%search_path=public%', 'contrato: combo com search_path fixo');

  SELECT prosecdef INTO v_definer
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_cadastro_embalagem';
  PERFORM public.test_assert(v_definer, 'contrato: embalagem é SECURITY DEFINER');
  SELECT array_to_string(proconfig, ',') INTO v_search
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'salvar_cadastro_embalagem';
  PERFORM public.test_assert(v_search LIKE '%search_path=public%', 'contrato: embalagem com search_path fixo');
END;
$$;

\echo 0147_OK
