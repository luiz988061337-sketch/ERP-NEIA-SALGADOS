-- E02.12.4.1 — ensaio local (PostgreSQL 17 descartável) da persistência de
-- receitas-base, custo histórico de insumos, lote fabricado e CMV.
--
-- Executado por scripts/homologacao-pg17/ensaiar-e02-12-4.ps1 DEPOIS de
-- aplicar 0000-0160 em cluster novo. Termina com ROLLBACK: nada permanece.
--
-- Cobre somente os contratos novos/alterados nesta etapa. Não repete as 257
-- verificações anteriores nem toca em Production/homologação.
\set ON_ERROR_STOP on

BEGIN;

-- =============================================
-- 1. Massa de teste (dados sintéticos)
-- =============================================
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'admin@local.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'producao@local.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'financeiro@local.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'atendente@local.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'contador@local.test');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'producao'),
  ('00000000-0000-0000-0000-0000000000a3', 'financeiro'),
  ('00000000-0000-0000-0000-0000000000a4', 'atendente');

INSERT INTO public.user_roles (user_id, role)
SELECT '00000000-0000-0000-0000-0000000000a5'::uuid, r
FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r)
WHERE r::text = 'contador';

INSERT INTO public.categorias (id, nome, slug, ordem)
VALUES ('00000000-0000-0000-0000-0000000000c1', 'Salgados', 'salgados-teste', 1);

INSERT INTO public.produtos (id, categoria_id, nome, preco, estoque) VALUES
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'Coxinha', 8.00, 0),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1', 'Risoles', 8.00, 0);

INSERT INTO public.sabores_estoque (chave, categoria, nome, ordem, produto_id) VALUES
  ('coxinha-teste', 'fritos', 'Coxinha', 30001, '00000000-0000-0000-0000-0000000000b1'),
  ('risoles-teste', 'fritos', 'Risoles', 30002, '00000000-0000-0000-0000-0000000000b2');

INSERT INTO public.insumos (id, nome, unidade_base, estoque_atual, custo_medio) VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'Farinha', 'g', 0, 0),
  ('00000000-0000-0000-0000-0000000000d2', 'Queijo', 'un', 0, 0);

INSERT INTO public.fornecedores (id, nome) VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'Fornecedor Teste');

-- Fichas: A consome 100 g/un; B consome 10 g/un. Ambas baixam na fabricação.
INSERT INTO public.fichas_tecnicas (id, produto_id, rendimento, perda_pct, por_cento, obs, status_rendimento, origem_consumo)
VALUES
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 1, 0, false, '', 'confirmado', 'por_fabricacao'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b2', 1, 0, false, '', 'confirmado', 'por_fabricacao');

INSERT INTO public.ficha_itens (ficha_id, insumo_id, quantidade, unidade) VALUES
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000d1', 100, 'g'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000d1', 10, 'g');

-- Compras para custo histórico diferente por lote.
INSERT INTO public.compras (id, fornecedor_id, status) VALUES
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000e1', 'enviada'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000e1', 'enviada'),
  ('00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-0000000000e1', 'enviada');

INSERT INTO public.compra_itens (id, compra_id, insumo_id, quantidade, unidade, custo_unitario) VALUES
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000d1', 1, 'kg', 10.00),
  ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000d1', 1, 'kg', 20.00),
  ('00000000-0000-0000-0000-000000000203', '00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-0000000000d1', 1, 'kg', 30.00);

CREATE FUNCTION pg_temp.assert_true(p_cond boolean, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN
    RAISE EXCEPTION 'FALHA: %', p_msg;
  END IF;
END $$;

-- =============================================
-- 2. Receitas-base, ciclos, versões e espelho legado (0156)
-- =============================================
DO $t0156$
DECLARE
  v_admin uuid := '00000000-0000-0000-0000-0000000000a1';
  v_atend uuid := '00000000-0000-0000-0000-0000000000a4';
  v_receita_a uuid := gen_random_uuid();
  v_receita_b uuid := gen_random_uuid();
  v_receita_vazia uuid := gen_random_uuid();
  v_qtd numeric;
  v_status text;
  v_versao jsonb;
  v_antes integer;
  v_depois integer;
  v_bloqueou boolean := false;
  v_mirror numeric;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  INSERT INTO public.receitas_base (id, nome, tipo, rendimento, unidade_rendimento, status_rendimento, perda_pct)
  VALUES (v_receita_a, 'Recheio teste', 'recheio', 100, 'g', 'estimado', 10);

  INSERT INTO public.receitas_base (id, nome, tipo, rendimento, unidade_rendimento, status_rendimento)
  VALUES (v_receita_b, 'Massa teste', 'massa', 100, 'un', 'confirmado');

  -- Sub-receita: 50 g de recheio por unidade de massa.
  INSERT INTO public.receita_componentes (receita_id, tipo_componente, insumo_id, quantidade, unidade)
  VALUES (v_receita_a, 'insumo', '00000000-0000-0000-0000-0000000000d1', 50, 'g');
  INSERT INTO public.receita_componentes (receita_id, tipo_componente, componente_receita_id, quantidade, unidade)
  VALUES (v_receita_b, 'receita', v_receita_a, 50, 'un');

  -- 100 un de massa -> 50 un de recheio -> 50 g * (50/100 * 1,10) = 27,5 g
  SELECT quantidade_base, status INTO v_qtd, v_status
    FROM public.receita_necessidades(v_receita_b, 100) LIMIT 1;
  PERFORM pg_temp.assert_true(v_status = 'ok', 'receita: status ok');
  PERFORM pg_temp.assert_true(v_qtd = 27.5, 'receita: expansão proporcional com perda (27,5 g), veio ' || coalesce(v_qtd::text, 'null'));

  -- Ciclo A -> B -> A deve falhar.
  INSERT INTO public.receitas_base (id, nome, tipo, rendimento, unidade_rendimento)
  VALUES (v_receita_vazia, 'Ciclo teste', 'outro', 1, 'un');
  INSERT INTO public.receita_componentes (receita_id, tipo_componente, componente_receita_id, quantidade, unidade)
  VALUES (v_receita_vazia, 'receita', v_receita_b, 1, 'un');
  BEGIN
    INSERT INTO public.receita_componentes (receita_id, tipo_componente, componente_receita_id, quantidade, unidade)
    VALUES (v_receita_a, 'receita', v_receita_vazia, 1, 'un');
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'receita: ciclo bloqueado no banco');

  -- Versão: snapshot + nova versão, sem reescrever a anterior.
  v_versao := public.registrar_versao_ficha('00000000-0000-0000-0000-0000000000f1', 'ensaio');
  PERFORM pg_temp.assert_true((v_versao->>'registrada')::boolean, 'ficha: versão registrada');
  PERFORM pg_temp.assert_true((v_versao->>'nova_versao')::integer = 2, 'ficha: versão incrementada');

  v_bloqueou := false;
  BEGIN
    UPDATE public.ficha_versoes SET motivo = 'reescrita' WHERE ficha_id = '00000000-0000-0000-0000-0000000000f1';
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'ficha: versão não aceita UPDATE');

  -- Espelho legado: ficha_itens -> ficha_componentes.
  SELECT quantidade INTO v_mirror FROM public.ficha_componentes
   WHERE ficha_id = '00000000-0000-0000-0000-0000000000f1' AND insumo_id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.assert_true(v_mirror = 100, 'ficha: backfill espelhou 100 g');

  UPDATE public.ficha_itens SET quantidade = 120
   WHERE ficha_id = '00000000-0000-0000-0000-0000000000f1' AND insumo_id = '00000000-0000-0000-0000-0000000000d1';
  SELECT quantidade INTO v_mirror FROM public.ficha_componentes
   WHERE ficha_id = '00000000-0000-0000-0000-0000000000f1' AND insumo_id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.assert_true(v_mirror = 120, 'ficha: alteração legada espelhada (120 g)');

  UPDATE public.ficha_itens SET quantidade = 100
   WHERE ficha_id = '00000000-0000-0000-0000-0000000000f1' AND insumo_id = '00000000-0000-0000-0000-0000000000d1';

  -- Autorização: atendente não versiona ficha.
  PERFORM set_config('request.jwt.claim.sub', v_atend::text, true);
  v_bloqueou := false;
  BEGIN
    PERFORM public.registrar_versao_ficha('00000000-0000-0000-0000-0000000000f1', 'x');
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'ficha: atendente não versiona');
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- Rendimento nunca vira "confirmado" por omissão.
  PERFORM pg_temp.assert_true(
    (SELECT status_rendimento FROM public.fichas_tecnicas WHERE id = '00000000-0000-0000-0000-0000000000f2') = 'confirmado',
    'ficha: status explícito preservado'
  );
END;
$t0156$;

-- =============================================
-- 3. Custo histórico de insumos (0157)
-- =============================================
DO $t0157$
DECLARE
  v_admin uuid := '00000000-0000-0000-0000-0000000000a1';
  v_res jsonb;
  v_custo1 numeric;
  v_custo2 numeric;
  v_status1 text;
  v_chave uuid := gen_random_uuid();
  v_movs integer;
  v_estoque numeric;
  v_bloqueou boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000201', 1, 'kg', '2027-01-01', gen_random_uuid(), NULL, 0, 0, 'NF-1', false);
  v_custo1 := (v_res->>'custo_unitario_base')::numeric;
  v_status1 := v_res->>'custo_status';
  PERFORM pg_temp.assert_true(v_custo1 = 0.01, 'compra 1: custo base 0,01/g, veio ' || v_custo1::text);
  PERFORM pg_temp.assert_true(v_status1 = 'estimado', 'compra 1: sem confirmação => estimado');

  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000202', 1, 'kg', '2027-06-01', gen_random_uuid(), NULL, 2, 2, 'NF-2', true);
  v_custo2 := (v_res->>'custo_unitario_base')::numeric;
  PERFORM pg_temp.assert_true(v_custo2 = 0.02, 'compra 2: (20-2+2)/1000 = 0,02/g, veio ' || v_custo2::text);
  PERFORM pg_temp.assert_true((v_res->>'custo_status') = 'confirmado', 'compra 2: confirmada');

  -- Replay idempotente pela chave do lote.
  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000203', 1, 'kg', '2027-12-01', v_chave, NULL, 0, 0, 'NF-3', true);
  PERFORM pg_temp.assert_true((v_res->>'status') = 'recebido', 'compra 3: recebida');
  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000203', 1, 'kg', '2027-12-01', v_chave, NULL, 0, 0, 'NF-3', true);
  PERFORM pg_temp.assert_true((v_res->>'status') = 'ja_recebido', 'compra 3: replay não duplica');
  SELECT count(*) INTO v_movs FROM public.insumo_lotes
   WHERE insumo_id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.assert_true(v_movs = 3, 'compra: 3 lotes, sem duplicar (veio ' || v_movs::text || ')');

  -- Reposição (custo_medio) não reescreve o custo histórico dos lotes.
  UPDATE public.insumos SET custo_medio = 99
   WHERE id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.assert_true(
    (SELECT custo_unitario FROM public.insumo_lotes
      WHERE insumo_id = '00000000-0000-0000-0000-0000000000d1' AND validade = '2027-01-01') = 0.01,
    'reposição não altera custo histórico'
  );
  SELECT estoque_atual INTO v_estoque FROM public.insumos
   WHERE id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.assert_true(v_estoque = 3000, 'estoque de insumo = 3000 g, veio ' || v_estoque::text);

  -- Conversão não comprovada falha fechada.
  INSERT INTO public.compras (id, fornecedor_id, status)
  VALUES ('00000000-0000-0000-0000-000000000104', '00000000-0000-0000-0000-0000000000e1', 'enviada');
  INSERT INTO public.compra_itens (id, compra_id, insumo_id, quantidade, unidade, custo_unitario)
  VALUES ('00000000-0000-0000-0000-000000000204', '00000000-0000-0000-0000-000000000104',
          '00000000-0000-0000-0000-0000000000d2', 1, 'cx', 12.00);
  BEGIN
    PERFORM public.receber_compra_item_detalhado(
      '00000000-0000-0000-0000-000000000204', 1, 'cx', NULL, gen_random_uuid(), NULL, 0, 0, 'NF-4', true);
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'conversão cx->un sem fator comprovado falha');

  INSERT INTO public.insumo_conversoes (insumo_id, unidade_compra, fator_para_base, comprovado)
  VALUES ('00000000-0000-0000-0000-0000000000d2', 'cx', 12, true);
  v_res := public.receber_compra_item_detalhado(
    '00000000-0000-0000-0000-000000000204', 1, 'cx', NULL, gen_random_uuid(), NULL, 0, 0, 'NF-4', true);
  PERFORM pg_temp.assert_true((v_res->>'quantidade_base')::numeric = 12, 'conversão comprovada cx->12 un');
END;
$t0157$;

-- =============================================
-- 4. Fabricação múltipla com custo (0158)
-- =============================================
DO $t0158$
DECLARE
  v_admin uuid := '00000000-0000-0000-0000-0000000000a1';
  v_lanc jsonb;
  v_chave uuid;
  v_res jsonb;
  v_lote1 uuid;
  v_lote2 uuid;
  v_lote3 uuid;
  v_lote4 uuid;
  v_custo numeric;
  v_status text;
  v_movs integer;
  v_estoque numeric;
  v_bloqueou boolean := false;
  v_soma_op numeric;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- Fabricação 1 e 2: 10 un de Coxinha cada (lotes com custo diferente).
  v_chave := gen_random_uuid();
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(jsonb_build_object('sabor', 'coxinha-teste', 'quantidade', 10)),
    CURRENT_DATE, CURRENT_DATE + 30, 'T1', v_chave, 'fp-T1', 'ensaio', 0, true, NULL);
  v_lote1 := (v_res->'lotes'->0->>'lote_id')::uuid;
  v_custo := (v_res->'custos'->0->>'custo_unitario')::numeric;
  v_status := v_res->'custos'->0->>'status';
  PERFORM pg_temp.assert_true(v_custo = 1.00, 'fabricação 1: custo unitário 1,00, veio ' || coalesce(v_custo::text, 'null'));
  PERFORM pg_temp.assert_true(v_status = 'estimado', 'fabricação 1: custo de compra estimado rebaixa o status, veio ' || coalesce(v_status, 'null'));

  v_chave := gen_random_uuid();
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(jsonb_build_object('sabor', 'coxinha-teste', 'quantidade', 10)),
    CURRENT_DATE, CURRENT_DATE + 30, 'T2', v_chave, 'fp-T2', 'ensaio', 0, true, NULL);
  v_lote2 := (v_res->'lotes'->0->>'lote_id')::uuid;
  v_custo := (v_res->'custos'->0->>'custo_unitario')::numeric;
  PERFORM pg_temp.assert_true(v_custo = 2.00, 'fabricação 2: custo 2,00 (lote posterior, não retroativo), veio ' || coalesce(v_custo::text, 'null'));
  PERFORM pg_temp.assert_true(
    (SELECT custo_unitario FROM public.lote_fabricado_custo WHERE lote_id = v_lote1) = 1.00,
    'fabricação 1: custo histórico preservado após compra mais cara'
  );

  -- Replay: mesma chave/fingerprint não consome insumo de novo.
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(jsonb_build_object('sabor', 'coxinha-teste', 'quantidade', 10)),
    CURRENT_DATE, CURRENT_DATE + 30, 'T2', v_chave, 'fp-T2', 'ensaio', 0, true, NULL);
  SELECT count(*) INTO v_movs FROM public.insumo_movimentacoes
   WHERE referencia = 'lote:' || v_lote2::text;
  PERFORM pg_temp.assert_true(v_movs = 1, 'fabricação 2: replay sem segunda baixa (veio ' || v_movs::text || ')');

  -- Fabricação 3: dois sabores, custo operacional rateado.
  v_chave := gen_random_uuid();
  v_res := public.registrar_fabricacao_multipla_custo(
    jsonb_build_array(
      jsonb_build_object('sabor', 'coxinha-teste', 'quantidade', 5),
      jsonb_build_object('sabor', 'risoles-teste', 'quantidade', 5)
    ),
    CURRENT_DATE, CURRENT_DATE + 30, 'T3', v_chave, 'fp-T3', 'ensaio', 10.00, true, 'quantidade');
  SELECT (l->>'lote_id')::uuid INTO v_lote3 FROM jsonb_array_elements(v_res->'lotes') l
   WHERE l->>'sabor' = 'coxinha-teste';
  SELECT (l->>'lote_id')::uuid INTO v_lote4 FROM jsonb_array_elements(v_res->'lotes') l
   WHERE l->>'sabor' = 'risoles-teste';
  SELECT sum((c->>'custo_operacional')::numeric) INTO v_soma_op
    FROM jsonb_array_elements(v_res->'custos') c;
  PERFORM pg_temp.assert_true(v_soma_op = 10.00, 'fabricação 3: operacional rateado sem perda (10,00), veio ' || coalesce(v_soma_op::text, 'null'));
  PERFORM pg_temp.assert_true(
    (SELECT custo_operacional FROM public.lote_fabricado_custo WHERE lote_id = v_lote3) = 5.00,
    'fabricação 3: Coxinha com 5,00 de operacional'
  );
  PERFORM pg_temp.assert_true(
    (SELECT custo_insumos FROM public.lote_fabricado_custo WHERE lote_id = v_lote3) = 15.00,
    'fabricação 3: Coxinha consumiu 500 g a 0,03/g'
  );
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.insumo_movimentacoes WHERE referencia = 'lote:' || v_lote3::text) = 1,
    'fabricação 3: uma baixa por insumo (sem dupla movimentação)'
  );
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.lote_fabricado_origem WHERE lote_id = v_lote3) >= 1,
    'fabricação 3: rastreabilidade insumo -> lote fabricado'
  );

  -- Falta de insumo aborta o lote inteiro (rollback).
  SELECT estoque_atual INTO v_estoque FROM public.insumos
   WHERE id = '00000000-0000-0000-0000-0000000000d1';
  BEGIN
    PERFORM public.registrar_fabricacao_multipla_custo(
      jsonb_build_array(jsonb_build_object('sabor', 'coxinha-teste', 'quantidade', 100)),
      CURRENT_DATE, CURRENT_DATE + 30, 'T4', gen_random_uuid(), 'fp-T4', 'ensaio', 0, true, NULL);
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'fabricação: insumo insuficiente aborta');
  PERFORM pg_temp.assert_true(
    NOT EXISTS (SELECT 1 FROM public.lotes WHERE codigo LIKE 'T4%'),
    'fabricação: lote não fica órfão quando o consumo falha'
  );
  PERFORM pg_temp.assert_true(
    (SELECT estoque_atual FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d1') = v_estoque,
    'fabricação: estoque de insumo intacto após rollback'
  );

  -- A fritura/preparo não baixa insumo de ficha por_fabricacao.
  INSERT INTO public.pedidos (id, cliente_nome, telefone, endereco, bairro, cidade, status, total)
  VALUES ('00000000-0000-0000-0000-000000000301', 'Cliente', '11999999999', 'Rua 1', 'Centro', 'Sao Paulo', 'recebido', 32.00);
  INSERT INTO public.pedido_itens (pedido_id, produto_id, nome, preco_unitario, quantidade)
  VALUES ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-0000000000b1', 'Coxinha', 8.00, 4);
  SELECT estoque_atual INTO v_estoque FROM public.insumos
   WHERE id = '00000000-0000-0000-0000-0000000000d1';
  UPDATE public.pedidos SET status = 'em_producao'
   WHERE id = '00000000-0000-0000-0000-000000000301';
  PERFORM pg_temp.assert_true(
    (SELECT estoque_atual FROM public.insumos WHERE id = '00000000-0000-0000-0000-0000000000d1') = v_estoque,
    'pedido: ficha por_fabricacao não baixa insumo duas vezes'
  );
END;
$t0158$;

-- =============================================
-- 5. CMV: alocação, competência, cancelamento e DRE (0159)
-- =============================================
DO $t0159$
DECLARE
  v_admin uuid := '00000000-0000-0000-0000-0000000000a1';
  v_fin uuid := '00000000-0000-0000-0000-0000000000a3';
  v_reserva uuid;
  v_lote2 uuid;
  v_res jsonb;
  v_antes integer;
  v_depois integer;
  v_bloqueou boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT lote_id INTO v_lote2 FROM public.lote_fabricado_custo c
    JOIN public.lotes l ON l.id = c.lote_id
   WHERE l.codigo = 'T2-coxinha-teste';

  PERFORM pg_temp.assert_true(
    (public.reservar_pedido_atomico('00000000-0000-0000-0000-000000000301')->>'status') = 'reservado',
    'CMV: reserva atômica criada');

  SELECT id INTO v_reserva FROM public.reservas_estoque
   WHERE pedido_id = '00000000-0000-0000-0000-000000000301' AND produto_id = '00000000-0000-0000-0000-0000000000b1';

  v_res := public.alocar_reserva_lote(v_reserva, v_lote2, 4, gen_random_uuid());
  PERFORM pg_temp.assert_true((v_res->>'status') = 'alocado', 'CMV: reserva alocada ao lote fabricado');

  -- Antes da efetivação não existe venda.
  v_res := public.reconhecer_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-ensaio-1', 'ensaio');
  PERFORM pg_temp.assert_true((v_res->>'status') = 'venda_nao_efetivada', 'CMV: não reconhece antes da entrega');

  UPDATE public.pedidos SET status = 'entregue', entregue_em = now()
   WHERE id = '00000000-0000-0000-0000-000000000301';

  v_res := public.reconhecer_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-ensaio-1', 'ensaio');
  PERFORM pg_temp.assert_true((v_res->>'status') = 'cmv_reconhecido', 'CMV: reconhecido na entrega');
  PERFORM pg_temp.assert_true((v_res->>'custo')::numeric = 8.00, 'CMV: 4 un x 2,00 = 8,00, veio ' || coalesce(v_res->>'custo', 'null'));
  PERFORM pg_temp.assert_true((v_res->>'cmv_status') = 'confirmado', 'CMV: status confirmado');

  v_res := public.reconhecer_cmv_pedido('00000000-0000-0000-0000-000000000301', 'cmv-ensaio-1b', 'ensaio');
  PERFORM pg_temp.assert_true((v_res->>'status') = 'ja_reconhecido', 'CMV: um único CMV por pedido');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.cmv_eventos
      WHERE pedido_id = '00000000-0000-0000-0000-000000000301' AND tipo = 'cmv') = 1,
    'CMV: sem duplicação de evento');

  v_res := public.cmv_apurado_periodo(CURRENT_DATE, CURRENT_DATE);
  PERFORM pg_temp.assert_true((v_res->>'cmv')::numeric = 8.00, 'DRE: CMV do período = 8,00');
  PERFORM pg_temp.assert_true((v_res->>'cmv_status') = 'confirmado', 'DRE: CMV confirmado (' || v_res::text || ')');

  -- Cancelamento após o consumo: estorno + perda explícita.
  v_res := public.cancelar_cmv_pedido(
    '00000000-0000-0000-0000-000000000301', 'cmv-ensaio-cancela', 'cliente desistiu após produção', true, true);
  PERFORM pg_temp.assert_true((v_res->>'status') = 'estornado', 'CMV: cancelamento estorna');
  PERFORM pg_temp.assert_true((v_res->>'perda_id') IS NOT NULL, 'CMV: perda registrada separadamente');

  v_res := public.cmv_apurado_periodo(CURRENT_DATE, CURRENT_DATE);
  PERFORM pg_temp.assert_true((v_res->>'cmv_parcial')::numeric = 0, 'DRE: CMV líquido 0 após estorno');
  PERFORM pg_temp.assert_true((v_res->>'perdas')::numeric = 8.00, 'DRE: perda de 8,00 preservada');

  -- Estorno exige autorização explícita.
  v_bloqueou := false;
  BEGIN
    PERFORM public.registrar_evento_cmv(
      '00000000-0000-0000-0000-000000000301', 'estorno', 'estorno-manual-1',
      0, -1, '[]'::jsonb, 'confirmado', NULL, 'sem autorização', false);
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'CMV: estorno sem autorização é recusado');

  -- Produção não registra evento financeiro.
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
  v_bloqueou := false;
  BEGIN
    PERFORM public.registrar_evento_cmv(
      '00000000-0000-0000-0000-000000000301', 'venda', 'venda-proibida-1',
      32, NULL, '[]'::jsonb, 'confirmado', NULL, 'x', false);
  EXCEPTION WHEN raise_exception THEN
    v_bloqueou := true;
  END;
  PERFORM pg_temp.assert_true(v_bloqueou, 'CMV: produção não registra evento financeiro');

  -- Pedido marcado como teste sai dos indicadores.
  PERFORM set_config('request.jwt.claim.sub', v_fin::text, true);
  INSERT INTO public.registros_teste (pedido_id, motivo, responsavel, chave_idempotencia)
  VALUES ('00000000-0000-0000-0000-000000000301', 'ensaio local', v_admin, gen_random_uuid());
  v_res := public.cmv_apurado_periodo(CURRENT_DATE, CURRENT_DATE);
  PERFORM pg_temp.assert_true((v_res->>'cmv_status') = 'desconhecido', 'DRE: pedido de teste excluído');
  PERFORM pg_temp.assert_true((v_res->>'perdas')::numeric = 0, 'DRE: perda de teste excluída');
END;
$t0159$;

-- =============================================
-- 6. RLS (0160)
-- =============================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

DO $rls_admin$
BEGIN
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.cmv_eventos) > 0, 'RLS: admin lê eventos de CMV');
END;
$rls_admin$;

-- Atendente não enxerga CMV nem custo de lote.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);
DO $rls_atend$
BEGIN
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.cmv_eventos) = 0, 'RLS: atendente não lê CMV');
  PERFORM pg_temp.assert_true((SELECT count(*) FROM public.lote_fabricado_custo) = 0, 'RLS: atendente não lê custo de lote');
END;
$rls_atend$;
RESET ROLE;

-- Anon não lê nada.
SET LOCAL ROLE anon;
DO $rls_anon$
BEGIN
  BEGIN
    PERFORM count(*) FROM public.cmv_eventos;
    RAISE EXCEPTION 'FALHA: anon leu cmv_eventos';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$rls_anon$;
RESET ROLE;

-- =============================================
-- 7. Preços comerciais preservados
-- =============================================
DO $precos$
BEGIN
  PERFORM pg_temp.assert_true(
    (SELECT preco FROM public.produtos WHERE id = '00000000-0000-0000-0000-0000000000b1') = 8.00,
    'preço do produto preservado');
  PERFORM pg_temp.assert_true(
    (SELECT count(*) FROM public.fichas_tecnicas
      WHERE id IN ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')
        AND rendimento = 1 AND origem_consumo = 'por_fabricacao') = 2,
    'fichas originais preservadas');
END;
$precos$;

ROLLBACK;
