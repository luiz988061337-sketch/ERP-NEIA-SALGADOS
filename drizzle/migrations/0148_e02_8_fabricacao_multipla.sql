-- E02.8.C — PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
-- Lançamento múltiplo de fabricação dos sabores: quantidades individuais, um
-- lote próprio por sabor, confirmação única e transação.
-- Complementa a E02.8.B (0147) sem alterar contratos existentes.
-- Regras desta migration:
--   * Uma única confirmação do operador grava o conjunto inteiro em uma
--     transação: qualquer falha no meio aborta tudo (zero lotes parciais).
--   * Quantidades ausentes/nulas/zero não geram lote (sem inventário automático).
--   * Cada sabor com quantidade válida vira um lote próprio (FEFO, status
--     controlado); quantidades são individuais, sem múltiplos de 50.
--   * Sabores podem repetir com sequências de lote distintas. Um lançamento
--     repetido (mesma chave + fingerprint) devolve a resposta gravada.
--   * Produtos sem vínculo persistido em sabores_estoque não entram no lançamento.
--   * E02.8.C.1: validade padrão com exceção opcional em cada item; preflight
--     somente leitura informa o contrato instalado e as identidades canônicas.
--   * Nenhuma regra financeira nova.
-- Ordens de aplicação, preflight e reversão: ver
-- docs/projeto-diretor/consolidacao-visual-funcional-v01/
-- plano-e02-8a-contratos-migrations.md e o cabeçalho da reversão ao final.
BEGIN;

-- =============================================
-- 1. Preflight — dependências obrigatórias
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.comercial_operacoes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique e reconcile 0146 antes da fabricacao (0148)';
  END IF;
  IF to_regclass('public.sabores_estoque') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: cadastro oficial de sabores (sabores_estoque)';
  END IF;
  IF to_regclass('public.produtos') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: produtos';
  END IF;
  IF to_regclass('public.lotes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: lotes (0023)';
  END IF;
  IF to_regclass('public.estoque_movimentacoes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: estoque_movimentacoes (0042)';
  END IF;
  IF to_regprocedure('public.registrar_mov_estoque(uuid, public.tipo_mov_estoque, integer, uuid, uuid, text, uuid, text, boolean)')
    IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: registrar_mov_estoque (0075/0107)';
  END IF;
END $$;

-- =============================================
-- 2. Preflight operacional — somente leitura
-- =============================================
-- A interface usa esta RPC para não simular disponibilidade: se a 0148 não
-- estiver instalada, se o perfil for inadequado ou se os recursos divergirem,
-- a confirmação permanece bloqueada. A lista é apenas identidade canônica; a
-- exibição dos 26 sabores continua vinda do catálogo oficial do cliente.
CREATE OR REPLACE FUNCTION public.consultar_contrato_fabricacao_multipla()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_autor uuid := auth.uid();
BEGIN
  IF NOT (public.has_role(v_autor, 'admin'::public.app_role) OR public.has_role(v_autor, 'producao'::public.app_role)) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores e da producao consultam a fabricacao';
  END IF;
  RETURN jsonb_build_object(
    'status', 'ok',
    'versao', 2,
    'recursos', jsonb_build_object(
      'validade_individual', true,
      'codigo_automatico', true,
      'lotes_individualizados', true,
      'lotes_repetidos', true
    ),
    'sabores', coalesce((
      SELECT jsonb_agg(jsonb_build_object('chave', s.chave, 'produto_id', s.produto_id) ORDER BY s.ordem)
        FROM public.sabores_estoque s
    ), '[]'::jsonb)
  );
END;
$$;

-- =============================================
-- 3. RPC — lançamento múltiplo de fabricação
-- =============================================
-- Contrato do payload:
--   p_lancamento: lista de itens `[{"sabor": "coxinha-frango", "quantidade": 30,
--                 "validade": "2026-12-15"}, ...]`; validade do item é opcional;
--                 quantidade inteira > 0; ausente/nula/zero não gera lote.
--   p_fabricacao: data de fabricação (<= hoje).
--   p_validade: validade padrão (>= max(fabricacao, hoje)); cada item pode ter
--               exceção própria, sujeita à mesma validação.
--   p_codigo_base: base do código do lote (1..80); cada sabor recebe
--                  "<base>-<sabor>"; colisão com lote existente é recusa.
--   p_chave_idempotencia / p_fingerprint: idempotência da confirmação única.
--   p_observacao: texto livre de auditoria (máx. 503).
-- Resposta: jsonb `{status, lotes: [{sabor, quantidade, lote_id, codigo}]}`.
CREATE OR REPLACE FUNCTION public.registrar_fabricacao_multipla(
  p_lancamento jsonb,
  p_fabricacao date,
  p_validade date,
  p_codigo_base text,
  p_chave_idempotencia uuid,
  p_fingerprint text,
  p_observacao text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fingerprint text;
  v_resposta jsonb;
  v_autor uuid := auth.uid();
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_lancamento jsonb;
  v_fabricacao date;
  v_validade date;
  v_validade_item date;
  v_codigo_base text;
  v_observacao text := left(btrim(coalesce(p_observacao, '')), 503);
  v_codigos text[] := ARRAY[]::text[];
  v_sequencia integer;
  v_assinatura text;
  v_item record;
  v_sabor text;
  v_quantidade integer;
  v_produto uuid;
  v_codigo text;
  v_lote_id uuid;
  v_lotes jsonb := '[]'::jsonb;
  v_soma bigint := 0;
  v_estoque integer;
  v_ativos bigint;
  v_reservado bigint;
BEGIN
  IF NOT (public.has_role(v_autor, 'admin'::public.app_role) OR public.has_role(v_autor, 'producao'::public.app_role)) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores e da producao registram fabricacao';
  END IF;
  IF p_chave_idempotencia IS NULL OR p_fingerprint IS NULL OR length(btrim(p_fingerprint)) = 0 THEN
    RAISE EXCEPTION 'idempotencia_obrigatoria: chave e fingerprint sao obrigatorios';
  END IF;
  IF p_lancamento IS NULL OR jsonb_typeof(p_lancamento) <> 'array' THEN
    RAISE EXCEPTION 'fabricacao_invalida: lancamento deve ser uma lista de sabores';
  END IF;
  IF jsonb_array_length(p_lancamento) = 0 OR jsonb_array_length(p_lancamento) > 64 THEN
    RAISE EXCEPTION 'fabricacao_invalida: informe entre 1 e 64 sabores por lancamento';
  END IF;

  -- Serializa repetições concorrentes da mesma confirmação antes de qualquer
  -- lote; a transação inteira continua atômica e o replay devolve a resposta.
  v_assinatura := jsonb_build_array(
    'fabricacao_multipla', v_autor, p_lancamento, p_fabricacao,
    p_validade, p_codigo_base, v_observacao, p_fingerprint
  )::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_chave_idempotencia::text, 0));
  SELECT fingerprint, resposta INTO v_fingerprint, v_resposta
    FROM public.comercial_operacoes
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    IF v_fingerprint IS DISTINCT FROM v_assinatura THEN
      RAISE EXCEPTION 'idempotencia_divergente: mesma chave com fingerprint diferente';
    END IF;
    RETURN v_resposta;
  END IF;

  v_fabricacao := p_fabricacao;
  v_validade := p_validade;
  v_codigo_base := btrim(coalesce(p_codigo_base, ''));
  IF v_fabricacao IS NULL OR v_validade IS NULL OR v_fabricacao > v_hoje OR v_validade < greatest(v_fabricacao, v_hoje)
     OR length(v_codigo_base) < 1 OR length(v_codigo_base) > 80 THEN
    RAISE EXCEPTION 'fabricacao_invalida: dados de fabricacao ou codigo invalidos';
  END IF;

  -- A mesma ordem de bloqueio é usada em todos os lançamentos.
  PERFORM p.id
    FROM public.produtos p
   WHERE p.id IN (
     SELECT s.produto_id FROM public.sabores_estoque s
     JOIN jsonb_array_elements(p_lancamento) e ON s.chave = btrim(e->>'sabor')
   )
   ORDER BY p.id FOR UPDATE OF p;

  FOR v_item IN
    SELECT e->>'sabor' AS sabor,
           (e->>'quantidade')::integer AS quantidade,
           e->>'validade' AS validade,
           coalesce((e->>'sequencia')::integer, 1) AS sequencia
      FROM jsonb_array_elements(p_lancamento) e
  LOOP
    v_sabor := btrim(v_item.sabor);
    v_quantidade := v_item.quantidade;
    IF v_sabor IS NULL OR length(v_sabor) < 3 THEN
      RAISE EXCEPTION 'sabor_invalido: %', v_sabor;
    END IF;
    v_sequencia := v_item.sequencia;
    IF v_sequencia NOT BETWEEN 1 AND 64 THEN
      RAISE EXCEPTION 'sequencia_de_lote_invalida: %', v_sequencia;
    END IF;
    v_codigo := v_codigo_base || '-' || v_sabor ||
      CASE WHEN v_sequencia > 1 THEN '-' || v_sequencia::text ELSE '' END;
    IF v_codigo = ANY(v_codigos) THEN
      RAISE EXCEPTION 'sabor_duplicado: %', v_sabor;
    END IF;
    v_codigos := array_append(v_codigos, v_codigo);
    IF v_quantidade IS NULL OR v_quantidade < 1 THEN
      CONTINUE;
    END IF;
    IF v_quantidade > 2147483647 THEN
      RAISE EXCEPTION 'quantidade_invalida: %', v_quantidade;
    END IF;
    IF v_soma + v_quantidade > 2147483647 THEN
      RAISE EXCEPTION 'quantidade_total_invalida: lancamento acima do limite operacional';
    END IF;
    v_soma := v_soma + v_quantidade;

    v_validade_item := coalesce(nullif(btrim(v_item.validade), '')::date, v_validade);
    IF v_validade_item IS NULL OR v_validade_item < greatest(v_fabricacao, v_hoje) THEN
      RAISE EXCEPTION 'validade_invalida: %', v_sabor;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.sabores_estoque s
       WHERE s.chave = v_sabor AND s.produto_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'sabor_desconhecido_ou_nao_vinculado: %', v_sabor;
    END IF;
    SELECT s.produto_id INTO v_produto
      FROM public.sabores_estoque s
     WHERE s.chave = v_sabor AND s.produto_id IS NOT NULL;
    IF length(v_codigo) > 80 THEN
      RAISE EXCEPTION 'lote_codigo_invalido: %', v_codigo;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.lotes l
       JOIN public.sabores_estoque s ON s.produto_id = l.produto_id
      WHERE s.chave = v_sabor AND lower(l.codigo) = lower(v_codigo)
    ) THEN
      RAISE EXCEPTION 'lote_duplicado: %', v_codigo;
    END IF;

    SELECT p.estoque INTO v_estoque FROM public.produtos p WHERE p.id = v_produto;
    SELECT coalesce(sum(l.restante) FILTER (WHERE l.status = 'ativo'), 0) INTO v_ativos
      FROM public.lotes l
     WHERE l.produto_id = v_produto;
    SELECT coalesce(sum(greatest(r.quantidade - coalesce(c.consumido, 0), 0)), 0) INTO v_reservado
      FROM public.reservas_estoque r
      LEFT JOIN LATERAL (
        SELECT sum(quantidade) AS consumido FROM public.reserva_consumos c WHERE c.reserva_id = r.id
      ) c ON true
     WHERE r.produto_id = v_produto AND r.status = 'ativa';
    IF v_estoque <> v_ativos - v_reservado THEN
      RAISE EXCEPTION 'Saldo legado divergente. Conciliate os lotes e as reservas antes de movimentar.';
    END IF;

    INSERT INTO public.lotes (produto_id, codigo, quantidade, restante, produzido_em, validade, status)
    VALUES (v_produto, v_codigo, v_quantidade, v_quantidade, v_fabricacao, v_validade_item, 'ativo')
    RETURNING id INTO v_lote_id;
    PERFORM public.registrar_mov_estoque(
      v_produto, 'entrada_manual'::public.tipo_mov_estoque, v_quantidade, v_lote_id,
      p_chave_idempotencia, 'lote_manual', v_autor,
      left('Fabricação múltipla' || CASE WHEN v_observacao <> '' THEN ' · ' || v_observacao ELSE '' END, 503), true
    );
    v_lotes := v_lotes || jsonb_build_array(
      jsonb_build_object(
        'sabor', v_sabor, 'quantidade', v_quantidade, 'lote_id', v_lote_id,
        'codigo', v_codigo, 'validade', v_validade_item
      )
    );
  END LOOP;

  v_resposta := jsonb_build_object(
    'status', 'registrado',
    'tipo', 'fabricacao_multipla',
    'total_lotes', jsonb_array_length(v_lotes),
    'lotes', v_lotes
  );
  INSERT INTO public.comercial_operacoes (chave_idempotencia, fingerprint, resposta)
  VALUES (p_chave_idempotencia, v_assinatura, v_resposta);
  RETURN v_resposta;
END;
$$;

-- =============================================
-- 4. Grants — verificação interna (admin/producao); sem anônimo
-- =============================================
REVOKE ALL ON FUNCTION public.consultar_contrato_fabricacao_multipla()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consultar_contrato_fabricacao_multipla()
  TO authenticated;
REVOKE ALL ON FUNCTION public.registrar_fabricacao_multipla(
  jsonb, date, date, text, uuid, text, text
)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_fabricacao_multipla(
  jsonb, date, date, text, uuid, text, text
)
  TO authenticated;

COMMIT;

-- =============================================
-- Reversão (somente após autorização; nunca em produção sem janela combinada)
-- =============================================
-- Antes do COMMIT: a própria transação reverte.
-- Depois do COMMIT, nesta ordem, preservando 0146/0147 e todos os dados de
-- outros domínios (exportar comercial_operacoes antes, se a auditoria exigir):
--   DROP FUNCTION public.registrar_fabricacao_multipla(jsonb, date, date, text, uuid, text, text);
--   DROP FUNCTION public.consultar_contrato_fabricacao_multipla();
-- Não reaplicar migration para "consertar" histórico. Nunca DROP improvisado.
