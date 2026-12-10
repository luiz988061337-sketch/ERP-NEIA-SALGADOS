-- E02.12.4.2 — ensaio de integração e segurança no schema completo local.
-- Executado por ensaiar-e02-12-4.ps1 DEPOIS de e02-12-4-persistencia.test.sql
-- (que termina em ROLLBACK). Este arquivo também termina em ROLLBACK.
--
-- Cobre:
--   * coexistência com 0142-0145, 0149/0150, 0151/0153, 0155;
--   * consumo do pedido expandindo sub-receitas (0161);
--   * E2E compra -> lote -> receita -> ficha -> fabricação -> FEFO -> custo
--     histórico -> venda -> efetivação -> CMV -> Financeiro;
--   * GUC neia.manutencao sem papel privilegiado NÃO autoriza;
--   * ciclo de receita continua bloqueado após o advisory lock.
\set ON_ERROR_STOP on

BEGIN;

CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN
    RAISE EXCEPTION 'FALHA: %', p_msg;
  END IF;
END $$;

-- =============================================
-- 1. Coexistência com os contratos já publicados
-- =============================================
DO $coex$
BEGIN
  PERFORM pg_temp.assert_true(
    to_regprocedure('public.registrar_venda_pdv_atomica(jsonb)') IS NOT NULL
    OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = 'public' AND p.proname = 'registrar_venda_pdv_atomica'),
    'coexistência: registrar_venda_pdv_atomica (0144/0145) presente');
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'registrar_pagamento_pedido_efetivo'),
    'coexistência: registrar_pagamento_pedido_efetivo (0142) presente');
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'compor_kit_e02_9_2'),
    'coexistência: kits 0149 presente');
  -- 0150 é replayável no ensaio: o worker privado do banco publicado
  -- (neia_operacao.consumir_insumos_pedido_interno) é emulado por
  -- publicado-consumo-insumos.sql antes da cadeia.
  PERFORM pg_temp.assert_true(
    to_regprocedure('neia_operacao.consumir_insumos_pedido_interno(uuid)') IS NOT NULL,
    'coexistência: worker privado publicado presente');
  PERFORM pg_temp.assert_true(
    to_regclass('public.embalagem_uso_pedido') IS NOT NULL
    AND to_regclass('public.embalagem_uso_lote') IS NOT NULL,
    'coexistência: tabelas de embalagem da 0150 presentes');
  PERFORM pg_temp.assert_true(
    pg_get_functiondef(to_regprocedure('public.consumir_insumos_pedido(uuid)'))
      LIKE '%consumir_insumos_pedido_impl%',
    'coexistência: RPC pública delega à implementação única (0161)');
  PERFORM pg_temp.assert_true(
    pg_get_functiondef(to_regprocedure('neia_operacao.consumir_insumos_pedido_interno(uuid)'))
      LIKE '%consumir_insumos_pedido_impl%',
    'coexistência: worker privado delega à implementação única (0161)');
  PERFORM pg_temp.assert_true(
    NOT has_function_privilege('anon','public.consumir_insumos_pedido(uuid)','EXECUTE')
    AND has_function_privilege('authenticated','public.consumir_insumos_pedido(uuid)','EXECUTE'),
    'ACL: RPC pública é de sessão autenticada, não de anônimo');
  PERFORM pg_temp.assert_true(
    NOT has_function_privilege('anon','neia_operacao.consumir_insumos_pedido_interno(uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated','neia_operacao.consumir_insumos_pedido_interno(uuid)','EXECUTE')
    AND NOT has_function_privilege('service_role','neia_operacao.consumir_insumos_pedido_interno(uuid)','EXECUTE'),
    'ACL: worker privado continua sem EXECUTE para os papéis da aplicação');
  PERFORM pg_temp.assert_true(
    NOT has_function_privilege('anon','public.consumir_insumos_pedido_impl(uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.consumir_insumos_pedido_impl(uuid)','EXECUTE'),
    'ACL: implementação única não é executável pela aplicação');
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'reconciliar_reserva_historica'),
    'coexistência: reconciliação 0151 presente');
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'encerrar_pedido_teste_reserva_sem_proveniencia'),
    'coexistência: encerramento 0153 presente');
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'resolver_item_comercial'),
    'coexistência: autoridade comercial 0155 presente');
END;
$coex$;

-- =============================================
-- 2. Massa sintética
-- =============================================
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'admin@local.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'producao@local.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'atendente@local.test');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'producao'),
  ('00000000-0000-0000-0000-0000000000a4', 'atendente');

INSERT INTO public.categorias (id, nome, slug, ordem)
VALUES ('00000000-0000-0000-0000-0000000000c1', 'Salgados', 'salgados-e2e', 1);

INSERT INTO public.produtos (id, categoria_id, nome, preco, estoque) VALUES
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'Congelado E2E', 8.00, 0),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1', 'PorPedido E2E', 8.00, 0);

INSERT INTO public.sabores_estoque (chave, categoria, nome, ordem, produto_id) VALUES
  ('congelado-e2e', 'fritos', 'Congelado E2E', 30003, '00000000-0000-0000-0000-0000000000b1');

INSERT INTO public.insumos (id, nome, unidade_base, estoque_atual, custo_medio) VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'Farinha E2E', 'g', 0, 0);

INSERT INTO public.fornecedores (id, nome) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'Fornecedor E2E');

INSERT INTO public.compras (id, fornecedor_id, status) VALUES
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000e1', 'enviada'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000e1', 'enviada');

INSERT INTO public.compra_itens (id, compra_id, insumo_id, quantidade, unidade, custo_unitario) VALUES
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000d1', 1, 'kg', 10.00),
  ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000d1', 1, 'kg', 20.00);

-- Receita-base: 100 g de recheio = 100 g de farinha.
INSERT INTO public.receitas_base (id, nome, tipo, rendimento, unidade_rendimento, status_rendimento)
VALUES ('00000000-0000-0000-0000-0000000000a9', 'Recheio E2E', 'recheio', 100, 'g', 'confirmado');
INSERT INTO public.receita_componentes (receita_id, tipo_componente, insumo_id, quantidade, unidade)
VALUES ('00000000-0000-0000-0000-0000000000a9', 'insumo', '00000000-0000-0000-0000-0000000000d1', 100, 'g');

-- Ficha A (fabricação): 100 g de farinha por unidade, via ficha_itens legada.
INSERT INTO public.fichas_tecnicas (id, produto_id, rendimento, perda_pct, por_cento, obs, status_rendimento, origem_consumo)
VALUES
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 1, 0, false, '', 'confirmado', 'por_fabricacao'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b2', 1, 0, false, '', 'confirmado', 'por_pedido');
INSERT INTO public.ficha_itens (ficha_id, insumo_id, quantidade, unidade)
VALUES ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', 100, 'g');

-- Ficha B (por pedido): 50 g direto + 100 g da receita-base por unidade.
INSERT INTO public.ficha_componentes (ficha_id, tipo_componente, insumo_id, quantidade, unidade, origem)
VALUES ('00000000-0000-0000-0000-0000000000f2', 'insumo', '00000000-0000-0000-0000-0000000000d1', 50, 'g', 'manual');
INSERT INTO public.ficha_componentes (ficha_id, tipo_componente, receita_id, quantidade, unidade, origem)
VALUES ('00000000-0000-0000-0000-0000000000f2', 'receita', '00000000-0000-0000-0000-0000000000a9', 100, 'g', 'manual');

-- =============================================
-- 3. Compras com custos diferentes
-- =============================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

DO $compras$
DECLARE v_res jsonb;
BEGIN
  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000201', 1, 'kg', '2027-01-01', gen_random_uuid(), NULL, 0, 0, 'NF-E2E-1', true);
  PERFORM pg_temp.assert_true((v_res->>'custo_unitario_base')::numeric = 0.01, 'E2E compra 1: 0,01/g');
  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000202', 1, 'kg', '2027-06-01', gen_random_uuid(), NULL, 0, 0, 'NF-E2E-2', true);
  PERFORM pg_temp.assert_true((v_res->>'custo_unitario_base')::numeric = 0.02, 'E2E compra 2: 0,02/g');
END;
$compras$;

-- =============================================
-- 4. Fabricação com custo histórico (5 un = 500 g do lote 1)
-- =============================================
DO $fab$
DECLARE
  v_res jsonb;
  v_lote uuid;
BEGIN
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(jsonb_build_object('sabor', 'congelado-e2e', 'quantidade', 5)),
    CURRENT_DATE, CURRENT_DATE + 30, 'E2E', gen_random_uuid(), 'fp-e2e-1', 'ensaio', 0, true, NULL);
  v_lote := (v_res->'lotes'->0->>'lote_id')::uuid;
  PERFORM pg_temp.assert_true((v_res->'custos'->0->>'custo_total')::numeric = 5.00,
    'E2E fabricação: 500 g x 0,01 = 5,00, veio ' || coalesce(v_res->'custos'->0->>'custo_total', 'null'));
  PERFORM pg_temp.assert_true((v_res->'custos'->0->>'custo_unitario')::numeric = 1.00, 'E2E fabricação: unitário 1,00');
  PERFORM pg_temp.assert_true((v_res->'custos'->0->>'status') = 'confirmado', 'E2E fabricação: confirmado');
END;
$fab$;

-- =============================================
-- 5. Pedido por_pedido com sub-receita (0161)
--    2 un -> 2*50 + 2*100 = 300 g, UMA baixa agregada.
-- =============================================
DO $pedido_b$
DECLARE
  v_qtd numeric;
  v_custo numeric;
  v_n integer;
BEGIN
  INSERT INTO public.pedidos (id, cliente_nome, telefone, endereco, bairro, cidade, status, total)
  VALUES ('00000000-0000-0000-0000-000000000302', 'Cliente B', '11999999999', 'Rua 1', 'Centro', 'Sao Paulo', 'recebido', 16.00);
  INSERT INTO public.pedido_itens (pedido_id, produto_id, nome, preco_unitario, quantidade)
  VALUES ('00000000-0000-0000-0000-000000000302', '00000000-0000-0000-0000-0000000000b2', 'PorPedido E2E', 8.00, 2);

  UPDATE public.pedidos SET status = 'em_producao' WHERE id = '00000000-0000-0000-0000-000000000302';

  SELECT count(*), sum(quantidade), sum(custo) INTO v_n, v_qtd, v_custo
    FROM public.insumo_movimentacoes
   WHERE referencia = '00000000-0000-0000-0000-000000000302' AND tipo = 'consumo';
  PERFORM pg_temp.assert_true(v_n = 1, 'sub-receita: insumo repetido agregado em 1 baixa, veio ' || v_n::text);
  PERFORM pg_temp.assert_true(v_qtd = 300, 'sub-receita: 300 g consumidos, veio ' || coalesce(v_qtd::text, 'null'));
  PERFORM pg_temp.assert_true(v_custo = 3.00, 'sub-receita: custo 3,00 (lote 1), veio ' || coalesce(v_custo::text, 'null'));

  -- Repetir o evento não baixa de novo.
  UPDATE public.pedidos SET status = 'recebido' WHERE id = '00000000-0000-0000-0000-000000000302';
  UPDATE public.pedidos SET status = 'em_producao' WHERE id = '00000000-0000-0000-0000-000000000302';
  SELECT count(*) INTO v_n FROM public.insumo_movimentacoes
   WHERE referencia = '00000000-0000-0000-0000-000000000302' AND tipo = 'consumo';
  PERFORM pg_temp.assert_true(v_n = 1, 'sub-receita: replay do status não duplica baixa');
END;
$pedido_b$;

-- =============================================
-- 5.1 O gatilho de produção continua exigindo papel (0083/lote 06)
-- =============================================
DO $gatilho$
DECLARE
  v_bloqueou boolean := false;
BEGIN
  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
  BEGIN
    UPDATE public.pedidos SET status = 'recebido' WHERE id = '00000000-0000-0000-0000-000000000302';
    UPDATE public.pedidos SET status = 'em_producao' WHERE id = '00000000-0000-0000-0000-000000000302';
  EXCEPTION WHEN insufficient_privilege THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou,
    'gatilho: atendente não consome insumo (mesma guarda do contrato publicado)');
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
END;
$gatilho$;

-- =============================================
-- 5.2 Embalagem cadastrada não é baixada pela ficha (0150)
-- =============================================
INSERT INTO public.insumos (id, nome, unidade_base, estoque_atual, categoria)
VALUES ('00000000-0000-0000-0000-0000000000d2', 'Caixa E2E', 'un', 100, 'embalagem');
INSERT INTO public.insumo_lotes (id, insumo_id, quantidade, restante, custo_unitario, validade)
VALUES ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d2', 100, 100, 0.25, CURRENT_DATE + 60);
INSERT INTO public.comercial_embalagens (insumo_id, tipo, capacidade, categorias)
VALUES ('00000000-0000-0000-0000-0000000000d2', 'caixa_50', 50, '{}');
INSERT INTO public.produtos (id, categoria_id, nome, preco, estoque)
VALUES ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000c1', 'ComEmbalagem E2E', 8.00, 0);
INSERT INTO public.fichas_tecnicas (id, produto_id, rendimento, perda_pct, por_cento, obs, status_rendimento, origem_consumo)
VALUES ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000b3', 1, 0, false, '', 'confirmado', 'por_pedido');
INSERT INTO public.ficha_componentes (ficha_id, tipo_componente, insumo_id, quantidade, unidade, origem)
VALUES ('00000000-0000-0000-0000-0000000000f3', 'insumo', '00000000-0000-0000-0000-0000000000d2', 2, 'un', 'manual');
INSERT INTO public.pedidos (id, cliente_nome, telefone, endereco, bairro, cidade, status, total)
VALUES ('00000000-0000-0000-0000-000000000303', 'Cliente C', '11999999999', 'Rua 2', 'Centro', 'Sao Paulo', 'recebido', 8.00);
INSERT INTO public.pedido_itens (pedido_id, produto_id, nome, preco_unitario, quantidade)
VALUES ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-0000000000b3', 'ComEmbalagem E2E', 8.00, 1);

DO $embalagem$
DECLARE
  v_estoque numeric;
  v_res jsonb;
BEGIN
  UPDATE public.pedidos SET status = 'em_producao' WHERE id = '00000000-0000-0000-0000-000000000303';

  SELECT estoque_atual INTO v_estoque FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d2';
  PERFORM pg_temp.assert_true(v_estoque = 100,
    '0150: embalagem cadastrada não é baixada pela ficha, estoque ' || coalesce(v_estoque::text,'null'));
  PERFORM pg_temp.assert_true(
    NOT EXISTS (SELECT 1 FROM public.insumo_movimentacoes
                 WHERE insumo_id = '00000000-0000-0000-0000-0000000000d2'
                   AND referencia = '00000000-0000-0000-0000-000000000303'),
    '0150: nenhum movimento de consumo da embalagem pela ficha');

  -- A baixa explícita de embalagem (0150) continua funcionando depois da 0161.
  v_res := public.registrar_embalagens_pedido(
    '00000000-0000-0000-0000-000000000303',
    '00000000-0000-0000-0000-000000000402',
    jsonb_build_object('00000000-0000-0000-0000-0000000000d2', 3), NULL, NULL);
  PERFORM pg_temp.assert_true((v_res->>'status') = 'registrado',
    '0150: baixa explícita de embalagem registrada, veio ' || coalesce(v_res->>'status','null'));
  SELECT estoque_atual INTO v_estoque FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d2';
  PERFORM pg_temp.assert_true(v_estoque = 97,
    '0150: 3 unidades baixadas no fluxo explícito, estoque ' || coalesce(v_estoque::text,'null'));
  PERFORM pg_temp.assert_true(
    EXISTS (SELECT 1 FROM public.insumo_movimentacoes
             WHERE insumo_id = '00000000-0000-0000-0000-0000000000d2'
               AND tipo = 'consumo'
               AND referencia = 'embalagem:00000000-0000-0000-0000-000000000402'),
    '0150: movimento da embalagem usa a referência do uso, não a do pedido');
END;
$embalagem$;

-- =============================================
-- 5.3 RPC pública: guardas e idempotência
-- =============================================
DO $rpc$
DECLARE
  v_res text;
  v_bloqueou boolean := false;
BEGIN
  PERFORM set_config('role', 'postgres', true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
  BEGIN
    PERFORM public.consumir_insumos_pedido('00000000-0000-0000-0000-000000000302');
  EXCEPTION WHEN insufficient_privilege THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'RPC pública: atendente é recusado');

  -- A baixa de insumo (perda) também exige papel: JWT sem papel privilegiado
  -- não pode contornar a guarda (COALESCE fecha a condição).
  v_bloqueou := false;
  BEGIN
    PERFORM public.consumir_insumo_fefo(
      '00000000-0000-0000-0000-0000000000d1', 1, 'perda-sem-papel', NULL, NULL, NULL, 'perda');
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'FEFO: sessão sem papel privilegiado é recusada');
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

  v_res := public.consumir_insumos_pedido('00000000-0000-0000-0000-000000000302');
  PERFORM pg_temp.assert_true(v_res = 'ja consumido',
    'RPC pública: repetição não baixa de novo, veio ' || coalesce(v_res,'null'));
END;
$rpc$;

-- =============================================
-- 6. Segunda fabricação: FEFO entre dois lotes
--    Restam 200 g do lote 1 + 800 g do lote 2 => 2,00 + 16,00 = 18,00.
-- =============================================
DO $fab2$
DECLARE
  v_res jsonb;
BEGIN
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(jsonb_build_object('sabor', 'congelado-e2e', 'quantidade', 10)),
    CURRENT_DATE, CURRENT_DATE + 30, 'E2E2', gen_random_uuid(), 'fp-e2e-2', 'ensaio', 0, true, NULL);
  PERFORM pg_temp.assert_true((v_res->'custos'->0->>'custo_total')::numeric = 18.00,
    'FEFO misto: 18,00, veio ' || coalesce(v_res->'custos'->0->>'custo_total', 'null'));
  PERFORM pg_temp.assert_true(
    (SELECT custo_unitario FROM public.lote_fabricado_custo c
      JOIN public.lotes l ON l.id = c.lote_id WHERE l.codigo = 'E2E-congelado-e2e') = 1.00,
    'histórico: custo do primeiro lote fabricado não mudou');
  PERFORM pg_temp.assert_true(
    (SELECT estoque_atual FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d1') = 200,
    'estoque final de insumo = 200 g');
END;
$fab2$;

-- =============================================
-- 7. Venda -> efetivação -> CMV -> Financeiro
-- =============================================
DO $cmv$
DECLARE
  v_reserva uuid;
  v_lote uuid;
  v_res jsonb;
  v_estoque_antes numeric;
  v_bloqueou boolean := false;
BEGIN
  SELECT lote_id INTO v_lote FROM public.lote_fabricado_custo c
    JOIN public.lotes l ON l.id = c.lote_id WHERE l.codigo = 'E2E-congelado-e2e';

  INSERT INTO public.pedidos (id, cliente_nome, telefone, endereco, bairro, cidade, status, total)
  VALUES ('00000000-0000-0000-0000-000000000301', 'Cliente A', '11999999999', 'Rua 1', 'Centro', 'Sao Paulo', 'recebido', 16.00);
  INSERT INTO public.pedido_itens (pedido_id, produto_id, nome, preco_unitario, quantidade)
  VALUES ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-0000000000b1', 'Congelado E2E', 8.00, 2);

  -- Reserva comercial não gera CMV.
  PERFORM pg_temp.assert_true(
    (public.reservar_pedido_atomico('00000000-0000-0000-0000-000000000301')->>'status') = 'reservado', 'E2E: reserva criada');
  PERFORM pg_temp.assert_true(
    NOT EXISTS (SELECT 1 FROM public.cmv_eventos WHERE pedido_id = '00000000-0000-0000-0000-000000000301'),
    'E2E: reserva não gera CMV');

  SELECT id INTO v_reserva FROM public.reservas_estoque
   WHERE pedido_id = '00000000-0000-0000-0000-000000000301' AND produto_id = '00000000-0000-0000-0000-0000000000b1';
  v_res := public.alocar_reserva_lote(v_reserva, v_lote, 2, gen_random_uuid());
  PERFORM pg_temp.assert_true((v_res->>'status') = 'alocado', 'E2E: reserva alocada ao lote');

  -- Fritura/forno não baixa insumo do congelado (por_fabricacao).
  SELECT estoque_atual INTO v_estoque_antes FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d1';
  UPDATE public.pedidos SET status = 'em_producao' WHERE id = '00000000-0000-0000-0000-000000000301';
  PERFORM pg_temp.assert_true(
    (SELECT estoque_atual FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d1') = v_estoque_antes,
    'E2E: preparo do congelado não baixa insumo de novo');

  UPDATE public.pedidos SET status = 'entregue', entregue_em = now()
   WHERE id = '00000000-0000-0000-0000-000000000301';
  v_res := public.reconhecer_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-e2e-1', 'ensaio');
  PERFORM pg_temp.assert_true((v_res->>'status') = 'cmv_reconhecido', 'E2E: CMV reconhecido na entrega');
  PERFORM pg_temp.assert_true((v_res->>'custo')::numeric = 2.00,
    'E2E: CMV 2 un x 1,00 = 2,00, veio ' || coalesce(v_res->>'custo', 'null'));

  v_res := public.reconhecer_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-e2e-2', 'ensaio');
  PERFORM pg_temp.assert_true((v_res->>'status') = 'ja_reconhecido', 'E2E: CMV não duplica');

  v_res := public.cmv_apurado_periodo(CURRENT_DATE, CURRENT_DATE);
  PERFORM pg_temp.assert_true((v_res->>'cmv')::numeric = 2.00, 'Financeiro: CMV do período 2,00');
  PERFORM pg_temp.assert_true((v_res->>'receita')::numeric = 16.00, 'Financeiro: receita de competência 16,00');

  -- Estorno exige admin; perda não é automática.
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
  BEGIN
    PERFORM public.cancelar_cmv_pedido('00000000-0000-0000-0000-000000000301', 'x-e2e', 'sem papel', true, true);
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'CMV: produção não cancela/estorna');
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

  v_res := public.cancelar_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-e2e-canc', 'devolução ensaiada', true, false);
  PERFORM pg_temp.assert_true((v_res->>'status') = 'estornado', 'CMV: estorno registrado');
  PERFORM pg_temp.assert_true((v_res->>'perda_id') IS NULL, 'CMV: sem perda automática na devolução');
  v_res := public.cmv_apurado_periodo(CURRENT_DATE, CURRENT_DATE);
  PERFORM pg_temp.assert_true((v_res->>'cmv')::numeric = 0, 'Financeiro: CMV líquido 0 após estorno');
  PERFORM pg_temp.assert_true((v_res->>'perdas')::numeric = 0, 'Financeiro: nenhuma perda inventada');
END;
$cmv$;

-- =============================================
-- 8. GUC neia.manutencao não é autorização independente
-- =============================================
DO $guc$
DECLARE
  v_bloqueou boolean := false;
BEGIN
  -- Usuário sem papel privilegiado define a GUC: continua sem autorização.
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
  PERFORM set_config('neia.manutencao', 'on', true);
  PERFORM pg_temp.assert_true(NOT public.manutencao_historico_autorizada(),
    'GUC: atendente com neia.manutencao=on NÃO é autorizado');
  BEGIN
    UPDATE public.cmv_eventos SET motivo = 'tentativa de reescrita';
  EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'GUC: histórico de CMV continua imutável para atendente');
  PERFORM set_config('neia.manutencao', 'off', true);

  -- Admin com a GUC consegue manutenção controlada (e fica auditável pelo papel).
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
  PERFORM set_config('neia.manutencao', 'on', true);
  PERFORM pg_temp.assert_true(public.manutencao_historico_autorizada(),
    'GUC: admin + neia.manutencao=on autorizado');
  PERFORM set_config('neia.manutencao', 'off', true);
  PERFORM pg_temp.assert_true(NOT public.manutencao_historico_autorizada(),
    'GUC: admin sem a GUC não altera histórico');
END;
$guc$;

-- =============================================
-- 9. Ciclo de receita continua bloqueado
-- =============================================
DO $ciclo$
DECLARE
  v_bloqueou boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.receita_componentes (receita_id, tipo_componente, componente_receita_id, quantidade, unidade)
    VALUES ('00000000-0000-0000-0000-0000000000a9', 'receita', '00000000-0000-0000-0000-0000000000a9', 1, 'un');
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'ciclo: auto-referência bloqueada após 0161');
END;
$ciclo$;

DO $e021243$
DECLARE
  v_pedido uuid := '00000000-0000-0000-0000-000000000399';
  v_produto uuid := '00000000-0000-0000-0000-0000000000b2';
  v_insumo uuid := '00000000-0000-0000-0000-0000000000d1';
  v_ficha uuid := '00000000-0000-0000-0000-0000000000f2';
  v_receita uuid := '00000000-0000-0000-0000-0000000000a9';
  v_chave uuid := gen_random_uuid();
  v_versao integer;
  v_antes numeric;
  v_recusou boolean := false;
  v_primeira jsonb;
  v_segunda jsonb;
BEGIN
  UPDATE public.receitas_base SET status_rendimento = 'desconhecido' WHERE id = v_receita;
  INSERT INTO public.pedidos(id, cliente_nome, telefone, endereco, bairro, cidade, status, total)
  VALUES (v_pedido, 'Cliente E02.12.4.3', '11999999999', 'Rua 1', 'Centro', 'Sao Paulo', 'recebido', 16);
  INSERT INTO public.pedido_itens(pedido_id, produto_id, nome, preco_unitario, quantidade)
  VALUES (v_pedido, v_produto, 'PorPedido E2E', 8, 2);
  SELECT estoque_atual INTO v_antes FROM public.insumos WHERE id = v_insumo;
  BEGIN
    UPDATE public.pedidos SET status = 'em_producao' WHERE id = v_pedido;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%rendimento_ausente%' THEN RAISE; END IF;
    v_recusou := true;
  END;
  PERFORM pg_temp.assert_true(v_recusou, 'E02.12.4.3: sub-receita inválida recusada');
  PERFORM pg_temp.assert_true((SELECT status FROM public.pedidos WHERE id = v_pedido) = 'recebido'
    AND (SELECT estoque_atual FROM public.insumos WHERE id = v_insumo) = v_antes
    AND NOT EXISTS(SELECT 1 FROM public.insumo_movimentacoes WHERE referencia = v_pedido::text),
    'E02.12.4.3: rollback de status e de baixa em necessidade inválida');
  UPDATE public.receitas_base SET status_rendimento = 'confirmado' WHERE id = v_receita;

  v_primeira := public.consumir_insumo_fefo(v_insumo, 1, 'perda-reenvio', auth.uid(), v_chave, NULL, 'perda');
  v_segunda := public.consumir_insumo_fefo(v_insumo, 1, 'perda-reenvio', auth.uid(), v_chave, NULL, 'perda');
  PERFORM pg_temp.assert_true(v_primeira->>'movimento_id' = v_segunda->>'movimento_id'
    AND (SELECT estoque_atual FROM public.insumos WHERE id = v_insumo) = v_antes - 1,
    'E02.12.4.3: repetir perda com mesma identidade não baixa novamente');

  SELECT versao_atual INTO v_versao FROM public.fichas_tecnicas WHERE id = v_ficha;
  v_recusou := false;
  BEGIN
    PERFORM public.editar_ficha_versionada(v_ficha, v_versao, 'remover_insumo',
      jsonb_build_object('id', gen_random_uuid()), 'regressão rollback');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'ficha_alteracao_nao_confirmada' THEN RAISE; END IF;
    v_recusou := true;
  END;
  PERFORM pg_temp.assert_true(v_recusou
    AND (SELECT versao_atual FROM public.fichas_tecnicas WHERE id = v_ficha) = v_versao
    AND NOT EXISTS (SELECT 1 FROM public.ficha_versoes WHERE ficha_id = v_ficha AND versao = v_versao),
    'E02.12.4.3: falha de edição não publica nova versão');
  SELECT versao_atual INTO v_versao FROM public.receitas_base WHERE id = v_receita;
  PERFORM public.editar_componente_receita_versionada(v_receita, v_versao, 'adicionar',
    jsonb_build_object('tipo_componente', 'insumo', 'insumo_id', '00000000-0000-0000-0000-0000000000d2', 'quantidade', 1, 'unidade', 'un'));
  PERFORM pg_temp.assert_true(
    (SELECT versao_atual FROM public.receitas_base WHERE id = v_receita) = v_versao + 1
    AND EXISTS(SELECT 1 FROM public.receita_versoes WHERE receita_id = v_receita AND versao = v_versao
      AND criado_por = auth.uid()),
    'E02.12.4.3: composição da receita e versão anterior gravadas juntas');
  v_recusou := false;
  BEGIN
    PERFORM public.editar_componente_receita_versionada(v_receita, v_versao, 'remover',
      jsonb_build_object('id', gen_random_uuid()));
  EXCEPTION WHEN serialization_failure THEN
    v_recusou := true;
  END;
  PERFORM pg_temp.assert_true(v_recusou, 'E02.12.4.3: rejeita edição com versão antiga');
  IF to_regclass('public.preco_historico') IS NULL THEN
    v_recusou := false;
    BEGIN
      PERFORM public.aplicar_preco_com_historico(v_produto, 8, 9, 'regressão local');
    EXCEPTION WHEN object_not_in_prerequisite_state THEN
      IF SQLERRM <> 'preco_historico_indisponivel' THEN RAISE; END IF;
      v_recusou := true;
    END;
    PERFORM pg_temp.assert_true(v_recusou AND (SELECT preco FROM public.produtos WHERE id = v_produto) = 8,
      'E02.12.4.3: preço preservado quando falta o histórico');
  ELSE
    PERFORM public.aplicar_preco_com_historico(v_produto, 8, 9, 'regressão local');
    PERFORM pg_temp.assert_true((SELECT preco FROM public.produtos WHERE id = v_produto) = 9
      AND EXISTS (SELECT 1 FROM public.preco_historico WHERE produto_id = v_produto
        AND preco_antigo = 8 AND preco_novo = 9 AND usuario = auth.uid()),
      'E02.12.4.3: preço e histórico com autor gravados juntos');
  END IF;
END;
$e021243$;

SELECT pg_temp.assert_true(
  public.cmv_pedido_efetivado('entregue', now(), NULL)
  AND public.cmv_pedido_efetivado('entregue', NULL, now())
  AND NOT public.cmv_pedido_efetivado('entregue', NULL, NULL)
  AND NOT public.cmv_pedido_efetivado('pronto', NULL, now()),
  'E02.12.4.3: entrega e retirada gravadas habilitam CMV, reserva e preparo não habilitam');
ROLLBACK;
