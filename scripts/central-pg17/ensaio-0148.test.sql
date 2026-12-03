-- Ensaio LOCAL da minuta 0148 — cluster descartável; nada remoto.
-- Cobre: permissão producao/admin, lançamento válido cria um lote por sabor,
-- replay idempotente, fingerprint divergente, sabor desconhecido, duplicado,
-- quantidade nula (skip), datas inválidas e rollback transacional.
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
INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-111111111111'::uuid),
  ('22222222-2222-2222-2222-222222222222'::uuid),
  ('33333333-3333-3333-3333-333333333333'::uuid);

INSERT INTO public.test_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('33333333-3333-3333-3333-333333333333', 'producao');

INSERT INTO public.produtos (id, nome, estoque) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Produto Ensaio A', 0),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Produto Ensaio B', 0);

INSERT INTO public.sabores_estoque (chave, categoria, nome, ordem, produto_id) VALUES
  ('coxinha-frango', 'Fritos', 'Coxinha de frango', 1, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  ('kibe', 'Fritos', 'Kibe', 2, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- =============================================
-- 01 · lançamento válido por produção cria um lote por sabor
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "coxinha-frango", "quantidade": 30}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-001',
    'e0000111-0000-0000-0000-000000000011', 'fp-011'
  );
  PERFORM public.test_assert(v_resp ->> 'status' = 'registrado', 'fab: status registrado');
  PERFORM public.test_assert(v_resp ->> 'total_lotes' = '1', 'fab: um lote registrado');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 1, 'fab: exatamente um lote criado');
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM public.lotes WHERE codigo = 'FRT-001-coxinha-frango'),
    'fab: codigo derivado do sabor'
  );
END;
$$;

-- =============================================
-- 02 · replay idempotente devolve a resposta sem duplicar lote
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "coxinha-frango", "quantidade": 30}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-001',
    'e0000111-0000-0000-0000-000000000011', 'fp-011'
  );
  PERFORM public.test_assert(v_resp ->> 'status' = 'registrado', 'fab: replay devolve status');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 1, 'fab: replay nao criou lote novo');
END;
$$;

-- =============================================
-- 03 · mesma chave com fingerprint divergente e recusada
-- =============================================
DO $$
DECLARE
  v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "coxinha-frango", "quantidade": 30}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-001',
      'e0000111-0000-0000-0000-000000000011', 'fp-DIFERENTE'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%idempotencia_divergente%', 'fab: fingerprint divergente recusada');
END;
$$;

-- =============================================
-- 04 · não administrador sem permissão é barrado
-- =============================================
DO $$
DECLARE
  v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '22222222-2222-2222-2222-222222222222', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "coxinha-frango", "quantidade": 30}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-001',
      'e0000112-0000-0000-0000-000000000012', 'fp-012'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sem_permissao%', 'fab: não-admin bloqueado');
END;
$$;

-- =============================================
-- 05 · sabor desconhecido aborta sem gravar nada
-- =============================================
DO $$
DECLARE
  v_erro text := '';
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "nao-existe", "quantidade": 5}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-002',
      'e0000113-0000-0000-0000-000000000013', 'fp-013'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sabor_desconhecido%', 'fab: sabor desconhecido recusado');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 1, 'fab: falha não gravou lote');
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.comercial_operacoes WHERE chave_idempotencia = 'e0000113-0000-0000-0000-000000000013'::uuid),
    'fab: falha não gravou operação'
  );
END;
$$;

-- =============================================
-- 06 · sabor duplicado na mesma lista é recusado
-- =============================================
DO $$
DECLARE
  v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "coxinha-frango", "quantidade": 5}, {"sabor": "coxinha-frango", "quantidade": 5}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-003',
      'e0000114-0000-0000-0000-000000000014', 'fp-014'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sabor_duplicado%', 'fab: sabor duplicado recusado');
END;
$$;

-- =============================================
-- 07 · quantidade nula não gera lote (sem inventário automático)
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "coxinha-frango", "quantidade": null}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-004',
    'e0000115-0000-0000-0000-000000000015', 'fp-015'
  );
  PERFORM public.test_assert(v_resp ->> 'status' = 'registrado', 'fab: lançamento com quantidade nula aceito');
  PERFORM public.test_assert(v_resp ->> 'total_lotes' = '0', 'fab: quantidade nula não gerou lote');
  PERFORM public.test_assert(jsonb_array_length(v_resp -> 'lotes') = 0, 'fab: resposta sem lotes');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 1, 'fab: quantidade nula não criou lote novo');
END;
$$;

-- =============================================
-- 08 · data de fabricação posterior ao hoje é recusada
-- =============================================
DO $$
DECLARE
  v_erro text := '';
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "coxinha-frango", "quantidade": 5}]'::jsonb,
      '2026-12-10'::date, '2026-12-20'::date, 'FRT-005',
      'e0000116-0000-0000-0000-000000000016', 'fp-016'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%fabricacao_invalida%', 'fab: fabricação futura recusada');
END;
$$;

-- =============================================
-- 09 · falha no segundo item aborta o lançamento inteiro (transacional)
-- =============================================
DO $$
DECLARE
  v_erro text := '';
  v_lotes integer;
  v_estoque_b integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "kibe", "quantidade": 12}, {"sabor": "nao-existe", "quantidade": 5}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-006',
      'e0000117-0000-0000-0000-000000000017', 'fp-017'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%sabor_desconhecido%', 'fab: falha no meio aborta');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 1, 'fab: transação não gravou lote parcial');
  SELECT estoque INTO v_estoque_b FROM public.produtos WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  PERFORM public.test_assert(v_estoque_b = 0, 'fab: estoque não foi alterado no rollback');
END;
$$;

-- =============================================
-- 10 · lançamento com dois sabores cria dois lotes separados
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "kibe", "quantidade": 12}, {"sabor": "coxinha-frango", "quantidade": 0}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-007',
    'e0000118-0000-0000-0000-000000000018', 'fp-018'
  );
  PERFORM public.test_assert(v_resp ->> 'status' = 'registrado', 'fab: lançamento aceito');
  PERFORM public.test_assert(v_resp ->> 'total_lotes' = '1', 'fab: quantidade zero não gerou lote (kibe apenas)');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 2, 'fab: lotes totais consistentes');
END;
$$;

-- =============================================
-- 11 · admin também pode lançar (permissão ampla)
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "kibe", "quantidade": 12}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-008',
    'e0000119-0000-0000-0000-000000000019', 'fp-019'
  );
  PERFORM public.test_assert(v_resp ->> 'status' = 'registrado', 'fab: admin autorizado');
  PERFORM public.test_assert(v_resp ->> 'total_lotes' = '1', 'fab: admin lançou um lote');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 3, 'fab: lotes totais consistentes');
END;
$$;

-- =============================================
-- 12 · preflight informa contrato v2 e identidades sem gravar
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '33333333-3333-3333-3333-333333333333', false);
  v_resp := public.consultar_contrato_fabricacao_multipla();
  PERFORM public.test_assert(v_resp ->> 'status' = 'ok', 'preflight: status ok');
  PERFORM public.test_assert(v_resp ->> 'versao' = '2', 'preflight: contrato versao 2');
  PERFORM public.test_assert(v_resp -> 'recursos' ->> 'validade_individual' = 'true', 'preflight: validade individual');
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM jsonb_array_elements(v_resp -> 'sabores') s WHERE s ->> 'chave' = 'kibe' AND s ->> 'produto_id' = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
    'preflight: identidade canonica do kibe'
  );
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 3, 'preflight: consulta nao grava lote');
END;
$$;

-- =============================================
-- 13 · validade padrão e exceção individual por lote
-- =============================================
DO $$
DECLARE
  v_resp jsonb;
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  v_resp := public.registrar_fabricacao_multipla(
    '[{"sabor": "kibe", "quantidade": 7, "validade": "2026-12-15"}, {"sabor": "coxinha-frango", "quantidade": 9}]'::jsonb,
    '2026-12-01'::date, '2026-12-10'::date, 'FRT-009',
    'e0000120-0000-0000-0000-000000000020', 'fp-020'
  );
  PERFORM public.test_assert(v_resp ->> 'total_lotes' = '2', 'validade: dois lotes no lancamento');
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM public.lotes WHERE codigo = 'FRT-009-kibe' AND validade = '2026-12-15'),
    'validade: excecao individual persistida'
  );
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM public.lotes WHERE codigo = 'FRT-009-coxinha-frango' AND validade = '2026-12-10'),
    'validade: padrao persistido no item sem excecao'
  );
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM jsonb_array_elements(v_resp -> 'lotes') l WHERE l ->> 'sabor' = 'kibe' AND l ->> 'validade' = '2026-12-15'),
    'validade: resposta rastreia validade individual'
  );
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 5, 'validade: dois novos lotes');
END;
$$;

-- =============================================
-- 14 · exceção individual inválida aborta sem lote parcial
-- =============================================
DO $$
DECLARE
  v_erro text := '';
  v_lotes integer;
BEGIN
  PERFORM set_config('neia.test_uid', '11111111-1111-1111-1111-111111111111', false);
  BEGIN
    PERFORM public.registrar_fabricacao_multipla(
      '[{"sabor": "kibe", "quantidade": 7, "validade": "2026-12-01"}, {"sabor": "coxinha-frango", "quantidade": 9}]'::jsonb,
      '2026-12-01'::date, '2026-12-10'::date, 'FRT-010',
      'e0000121-0000-0000-0000-000000000021', 'fp-021'
    );
  EXCEPTION WHEN others THEN v_erro := SQLERRM;
  END;
  PERFORM public.test_assert(v_erro LIKE '%validade_invalida%', 'validade: excecao vencida recusada');
  SELECT count(*) INTO v_lotes FROM public.lotes;
  PERFORM public.test_assert(v_lotes = 5, 'validade: rollback sem lote parcial');
END;
$$;

DO $$
DECLARE
  v_resp jsonb;
  v_data date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_itens jsonb := '[{"sabor":"kibe","quantidade":10},{"sabor":"kibe","quantidade":12,"sequencia":2}]';
  v_chave uuid := 'e0000122-0000-0000-0000-000000000022';
BEGIN
  SELECT public.registrar_fabricacao_multipla(v_itens, v_data, v_data + 4, 'FRT-011', v_chave, 'fp-022')
    INTO v_resp;
  PERFORM public.test_assert(v_resp->>'total_lotes' = '2', 'dois lotes para o mesmo sabor');
  PERFORM public.test_assert(
    EXISTS (SELECT 1 FROM public.lotes WHERE codigo = 'FRT-011-kibe-2' AND quantidade = 12),
    'segundo lote mantém código e quantidade próprios'
  );
  PERFORM public.test_assert(
    v_resp = public.registrar_fabricacao_multipla(v_itens, v_data, v_data + 4, 'FRT-011', v_chave, 'fp-022'),
    'replay não cria lotes adicionais'
  );
END;
$$;

DO $$
DECLARE
  v_combo jsonb := '{"nome":"Kit para ensaio","categoria":"Variados","composicao":"fixa","quantidadeBase":50,"precoBaseCentavos":5290,"disponivel":false,"disponivelPdv":false,"disponivelCardapio":false,"refrigerantes":{"preparado:vedete-taubaina-2l":1}}';
  v_resposta jsonb;
BEGIN
  INSERT INTO public.comercial_bebidas (chave, nome, preco_centavos)
  VALUES ('preparado:vedete-taubaina-2l', 'Vedete Taubaína 2L', 1200);
  v_resposta := public.salvar_combo_comercial('e02-9-1-ensaio', v_combo, '{"kibe":50}',
    'e0000123-0000-0000-0000-000000000023', 'fp-023');
  PERFORM public.test_assert(
    v_resposta->>'disponivel' = 'false' AND EXISTS (
      SELECT 1 FROM public.comercial_combo_bebidas WHERE combo_chave = 'e02-9-1-ensaio' AND quantidade = 1
    ), 'kit persiste composição de bebidas e segue inativo');
  BEGIN
    PERFORM public.salvar_combo_comercial('e02-9-1-ensaio', v_combo || '{"disponivel":true}', '{"kibe":50}',
      'e0000124-0000-0000-0000-000000000024', 'fp-024');
    RAISE EXCEPTION 'ativacao_indevida';
  EXCEPTION WHEN raise_exception THEN
    PERFORM public.test_assert(SQLERRM = 'combo_bebidas_apenas_rascunho_fixo', 'kit recusa ativação sem reserva');
  END;
END;
$$;

\echo 0148_OK
