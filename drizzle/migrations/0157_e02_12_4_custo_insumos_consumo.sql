-- ============================================================================
-- 0157 — E02.12.4.1: custo histórico de insumos, aquisição detalhada e consumo
-- FEFO com custo por lote.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Princípios:
--   * insumo_lotes.custo_unitario JÁ EXISTE (0075) e é a fonte do custo
--     histórico; não se cria coluna duplicada;
--   * custo 0/ausente nunca é tratado como custo confirmado;
--   * custo de reposição (insumos.custo_medio) não reescreve lote antigo;
--   * toda baixa de insumo passa por UMA função (consumir_insumo_fefo);
--   * conversão de compra -> base exige fator comprovado; sem isso, falha
--     fechada (nada de inventar "1 cx = 1 un").
--
-- Nada é aplicado remotamente. Reversão no rodapé.
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Preflight
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.insumos') IS NULL
     OR to_regclass('public.insumo_lotes') IS NULL
     OR to_regclass('public.insumo_movimentacoes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0075 antes da 0157';
  END IF;
  IF to_regprocedure('public.converter_unidade(numeric, text, text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: converter_unidade (0075)';
  END IF;
  IF to_regclass('public.compras') IS NULL OR to_regclass('public.compra_itens') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: compras/compra_itens (0075)';
  END IF;
  IF to_regclass('public.contas') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: contas (0072)';
  END IF;
END $$;

-- =============================================
-- 2. Colunas aditivas de custo/aquisição
-- =============================================
ALTER TABLE public.insumo_lotes
  ADD COLUMN IF NOT EXISTS custo_status text NOT NULL DEFAULT 'desconhecido',
  ADD COLUMN IF NOT EXISTS valor_bruto numeric(14,4),
  ADD COLUMN IF NOT EXISTS desconto numeric(14,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS despesas numeric(14,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS documento text,
  ADD COLUMN IF NOT EXISTS data_aquisicao date,
  ADD COLUMN IF NOT EXISTS chave_idempotencia uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'insumo_lotes_custo_status_check'
       AND conrelid = 'public.insumo_lotes'::regclass
  ) THEN
    ALTER TABLE public.insumo_lotes
      ADD CONSTRAINT insumo_lotes_custo_status_check
      CHECK (custo_status IN ('confirmado','estimado','desconhecido'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS insumo_lotes_chave_idempotencia_key
  ON public.insumo_lotes (chave_idempotencia)
  WHERE chave_idempotencia IS NOT NULL;

-- Backfill conservador: custo > 0 existente passa a "estimado", nunca
-- "confirmado" (não há prova documental retroativa) e nunca muda o valor.
UPDATE public.insumo_lotes
   SET custo_status = 'estimado'
 WHERE custo_unitario > 0
   AND custo_status = 'desconhecido';

ALTER TABLE public.insumo_movimentacoes
  ADD COLUMN IF NOT EXISTS custo_unitario numeric(14,6),
  ADD COLUMN IF NOT EXISTS custo_status text NOT NULL DEFAULT 'desconhecido',
  ADD COLUMN IF NOT EXISTS lote_id uuid REFERENCES public.insumo_lotes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lote_fabricacao_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS chave_idempotencia uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'insumo_movimentacoes_custo_status_check'
       AND conrelid = 'public.insumo_movimentacoes'::regclass
  ) THEN
    ALTER TABLE public.insumo_movimentacoes
      ADD CONSTRAINT insumo_movimentacoes_custo_status_check
      CHECK (custo_status IN ('confirmado','estimado','parcial','desconhecido'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS insumo_mov_chave_idempotencia_key
  ON public.insumo_movimentacoes (chave_idempotencia)
  WHERE chave_idempotencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS insumo_mov_lote_idx
  ON public.insumo_movimentacoes (lote_id) WHERE lote_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS insumo_mov_lote_fabricacao_idx
  ON public.insumo_movimentacoes (lote_fabricacao_id) WHERE lote_fabricacao_id IS NOT NULL;

COMMENT ON COLUMN public.insumo_lotes.custo_unitario IS
  'E02.12.4.1: custo histórico por unidade base. Preço posterior não reescreve este valor.';
COMMENT ON COLUMN public.insumo_lotes.custo_status IS
  'E02.12.4.1: confirmado | estimado | desconhecido. 0/ausente nunca é confirmado.';
COMMENT ON COLUMN public.insumos.custo_medio IS
  'E02.12.4.1: custo de reposição (média ponderada). NÃO é custo histórico de lote/CMV.';

-- =============================================
-- 3. Ledger de consumo por lote
-- =============================================
CREATE TABLE IF NOT EXISTS public.insumo_consumo_lote (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movimento_id   uuid NOT NULL REFERENCES public.insumo_movimentacoes(id) ON DELETE CASCADE,
  lote_id        uuid NOT NULL REFERENCES public.insumo_lotes(id) ON DELETE RESTRICT,
  insumo_id      uuid NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
  quantidade     numeric(14,4) NOT NULL CHECK (quantidade > 0),
  custo_unitario numeric(14,6),
  custo          numeric(14,4),
  custo_status   text NOT NULL DEFAULT 'desconhecido'
                 CHECK (custo_status IN ('confirmado','estimado','desconhecido')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (movimento_id, lote_id)
);
CREATE INDEX IF NOT EXISTS insumo_consumo_lote_lote_idx
  ON public.insumo_consumo_lote (lote_id);
CREATE INDEX IF NOT EXISTS insumo_consumo_lote_insumo_idx
  ON public.insumo_consumo_lote (insumo_id);

COMMENT ON TABLE public.insumo_consumo_lote IS
  'E02.12.4.1: alocação real de consumo por lote FEFO. Custo histórico preservado; nenhum backfill retroativo.';

-- =============================================
-- 4. Consumo FEFO único (usado por pedido, fabricação e perda)
-- =============================================
CREATE OR REPLACE FUNCTION public.consumir_insumo_fefo(
  p_insumo_id uuid,
  p_quantidade numeric,
  p_referencia text,
  p_usuario uuid DEFAULT NULL,
  p_chave_idempotencia uuid DEFAULT NULL,
  p_lote_fabricacao_id uuid DEFAULT NULL,
  p_tipo text DEFAULT 'consumo'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ins public.insumos;
  v_disponivel numeric;
  v_falta numeric;
  v_lote record;
  v_pega numeric;
  v_lotes uuid[] := ARRAY[]::uuid[];
  v_qtds numeric[] := ARRAY[]::numeric[];
  v_custos numeric[] := ARRAY[]::numeric[];
  v_status_lote text[] := ARRAY[]::text[];
  v_tem_confirmado boolean := false;
  v_tem_estimado boolean := false;
  v_tem_desconhecido boolean := false;
  v_custo_total numeric := 0;
  v_status text;
  v_mov_id uuid;
  v_existente uuid;
  v_i integer;
  v_resp jsonb;
  v_lotes_sem_custo text[] := ARRAY[]::text[];
BEGIN
  IF NOT COALESCE((auth.jwt() ->> 'role') = 'service_role'
       OR (v_uid IS NULL AND current_setting('role', true) = 'none'
           AND pg_catalog.pg_has_role(session_user, 'postgres', 'USAGE'))
       OR public.has_role(v_uid, 'admin')
       OR public.has_role(v_uid, 'financeiro')
       OR public.has_role(v_uid, 'producao'), false) THEN
    RAISE EXCEPTION 'sem_permissao_consumo_insumo';
  END IF;
  IF p_usuario IS NOT NULL AND p_usuario IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'usuario_consumo_divergente';
  END IF;
  IF p_insumo_id IS NULL OR p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'quantidade_invalida';
  END IF;
  IF p_tipo NOT IN ('consumo','perda') THEN
    RAISE EXCEPTION 'tipo_invalido: %', p_tipo;
  END IF;

  -- Idempotência: mesma chave devolve o resultado já gravado.
  IF p_chave_idempotencia IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('neia:insumo:' || p_chave_idempotencia::text, 0));
    SELECT id INTO v_existente FROM public.insumo_movimentacoes
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF FOUND THEN
      SELECT jsonb_build_object(
        'status', 'ja_consumido',
        'movimento_id', v_existente,
        'insumo_id', p_insumo_id,
        'quantidade', COALESCE((
          SELECT sum(quantidade) FROM public.insumo_consumo_lote WHERE movimento_id = v_existente
        ), 0),
        'custo_total', COALESCE((
          SELECT sum(custo) FROM public.insumo_consumo_lote WHERE movimento_id = v_existente
        ), 0),
        'custo_status', (SELECT custo_status FROM public.insumo_movimentacoes WHERE id = v_existente),
        'alocacoes', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'lote_id', lote_id, 'quantidade', quantidade,
            'custo_unitario', custo_unitario, 'custo', custo, 'custo_status', custo_status
          ) ORDER BY created_at, lote_id)
          FROM public.insumo_consumo_lote WHERE movimento_id = v_existente
        ), '[]'::jsonb)
      ) INTO v_resp;
      RETURN v_resp;
    END IF;
  END IF;

  SELECT * INTO v_ins FROM public.insumos WHERE id = p_insumo_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'insumo_nao_encontrado';
  END IF;

  SELECT COALESCE(SUM(restante), 0) INTO v_disponivel
    FROM public.insumo_lotes
   WHERE insumo_id = p_insumo_id AND restante > 0
     AND (validade IS NULL OR validade >= CURRENT_DATE);
  IF v_disponivel < p_quantidade THEN
    RAISE EXCEPTION 'estoque_insumo_insuficiente:%', p_insumo_id;
  END IF;

  v_falta := p_quantidade;
  FOR v_lote IN
    SELECT id, restante, custo_unitario, custo_status, validade
      FROM public.insumo_lotes
     WHERE insumo_id = p_insumo_id AND restante > 0
       AND (validade IS NULL OR validade >= CURRENT_DATE)
     ORDER BY validade NULLS LAST, created_at, id
     FOR UPDATE
  LOOP
    EXIT WHEN v_falta <= 0;
    v_pega := LEAST(v_lote.restante, v_falta);
    UPDATE public.insumo_lotes SET restante = restante - v_pega WHERE id = v_lote.id;

    v_lotes := v_lotes || v_lote.id;
    v_qtds := v_qtds || v_pega;
    IF v_lote.custo_unitario IS NOT NULL AND v_lote.custo_unitario > 0 THEN
      v_custos := v_custos || (v_pega * v_lote.custo_unitario);
      v_custo_total := v_custo_total + (v_pega * v_lote.custo_unitario);
      IF v_lote.custo_status = 'confirmado' THEN
        v_tem_confirmado := true;
      ELSE
        v_tem_estimado := true;
      END IF;
      v_status_lote := v_status_lote || COALESCE(v_lote.custo_status, 'estimado');
    ELSE
      v_custos := v_custos || 0;
      v_tem_desconhecido := true;
      v_status_lote := v_status_lote || 'desconhecido';
      v_lotes_sem_custo := v_lotes_sem_custo || v_lote.id::text;
    END IF;
    v_falta := v_falta - v_pega;
  END LOOP;

  IF v_tem_desconhecido AND (v_tem_confirmado OR v_tem_estimado) THEN
    v_status := 'parcial';
  ELSIF v_tem_desconhecido THEN
    v_status := 'desconhecido';
  ELSIF v_tem_estimado THEN
    v_status := 'estimado';
  ELSE
    v_status := 'confirmado';
  END IF;

  INSERT INTO public.insumo_movimentacoes (
    insumo_id, tipo, quantidade, saldo_antes, saldo_depois,
    custo, custo_unitario, custo_status, referencia, usuario,
    lote_fabricacao_id, chave_idempotencia
  ) VALUES (
    p_insumo_id, p_tipo, p_quantidade, v_ins.estoque_atual,
    v_ins.estoque_atual - p_quantidade, v_custo_total,
    CASE WHEN v_custo_total > 0 THEN v_custo_total / p_quantidade ELSE NULL END,
    v_status, COALESCE(p_referencia, ''), v_uid,
    p_lote_fabricacao_id, p_chave_idempotencia
  ) RETURNING id INTO v_mov_id;

  FOR v_i IN 1 .. array_length(v_lotes, 1) LOOP
    INSERT INTO public.insumo_consumo_lote (
      movimento_id, lote_id, insumo_id, quantidade, custo_unitario, custo, custo_status
    ) VALUES (
      v_mov_id, v_lotes[v_i], p_insumo_id, v_qtds[v_i],
      CASE WHEN v_qtds[v_i] > 0 AND v_custos[v_i] > 0 THEN v_custos[v_i] / v_qtds[v_i] ELSE NULL END,
      v_custos[v_i], v_status_lote[v_i]
    );
  END LOOP;

  UPDATE public.insumos
     SET estoque_atual = estoque_atual - p_quantidade, updated_at = now()
   WHERE id = p_insumo_id;

  RETURN jsonb_build_object(
    'status', CASE WHEN v_status = 'confirmado' THEN 'consumido' ELSE 'consumido_parcial' END,
    'movimento_id', v_mov_id,
    'insumo_id', p_insumo_id,
    'quantidade', p_quantidade,
    'custo_total', v_custo_total,
    'custo_unitario', CASE WHEN v_custo_total > 0 THEN v_custo_total / p_quantidade ELSE NULL END,
    'custo_status', v_status,
    'lotes_sem_custo', to_jsonb(v_lotes_sem_custo),
    'alocacoes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'lote_id', lote_id, 'quantidade', quantidade,
        'custo_unitario', custo_unitario, 'custo', custo, 'custo_status', custo_status
      ) ORDER BY created_at, lote_id)
      FROM public.insumo_consumo_lote WHERE movimento_id = v_mov_id
    ), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.consumir_insumo_fefo(uuid, numeric, text, uuid, uuid, uuid, text) IS
  'E02.12.4.1: única rotina de baixa física de insumo (FEFO), com custo histórico por lote e idempotência. Falha fechada sem estoque.';

-- =============================================
-- 5. Recebimento detalhado (conversão + desconto/despesas + custo histórico)
-- =============================================
CREATE OR REPLACE FUNCTION public.receber_compra_item_detalhado(
  p_item_id uuid,
  p_qtd numeric,
  p_unidade text,
  p_validade date DEFAULT NULL,
  p_chave_idempotencia uuid DEFAULT NULL,
  p_fator_conversao numeric DEFAULT NULL,
  p_desconto numeric DEFAULT 0,
  p_despesas numeric DEFAULT 0,
  p_documento text DEFAULT NULL,
  p_custo_confirmado boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ci record;
  v_ins record;
  v_compra record;
  v_forn record;
  v_unidade text;
  v_fator numeric;
  v_base numeric;
  v_qtd_compra numeric;
  v_bruto numeric;
  v_desconto numeric := GREATEST(COALESCE(p_desconto, 0), 0);
  v_despesas numeric := GREATEST(COALESCE(p_despesas, 0), 0);
  v_liquido numeric;
  v_custo_base numeric;
  v_status text;
  v_novo_custo numeric;
  v_tot_ped numeric;
  v_tot_rec numeric;
  v_lote_id uuid;
  v_existente record;
BEGIN
  IF NOT COALESCE((auth.jwt() ->> 'role') = 'service_role'
       OR (v_uid IS NULL AND current_setting('role', true) = 'none'
           AND pg_catalog.pg_has_role(session_user, 'postgres', 'USAGE'))
       OR public.has_role(v_uid, 'admin')
       OR public.has_role(v_uid, 'financeiro'), false) THEN
    RAISE EXCEPTION 'sem_permissao_recebimento';
  END IF;

  -- Replay idempotente: devolve o lote já gravado, sem nova conta/estoque.
  IF p_chave_idempotencia IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('neia:insumo:' || p_chave_idempotencia::text, 0));
    SELECT * INTO v_existente FROM public.insumo_lotes
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'status', 'ja_recebido', 'lote_id', v_existente.id,
        'quantidade_base', v_existente.quantidade,
        'custo_unitario_base', v_existente.custo_unitario,
        'custo_status', v_existente.custo_status
      );
    END IF;
  END IF;

  SELECT * INTO v_ci FROM public.compra_itens WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'compra_item_nao_encontrado';
  END IF;
  SELECT * INTO v_ins FROM public.insumos WHERE id = v_ci.insumo_id;
  SELECT * INTO v_compra FROM public.compras WHERE id = v_ci.compra_id;
  IF v_compra.status = 'cancelada' THEN
    RAISE EXCEPTION 'compra_cancelada';
  END IF;
  IF v_compra.status = 'recebida_total' THEN
    RAISE EXCEPTION 'compra_ja_totalizada';
  END IF;
  IF p_qtd IS NULL OR p_qtd <= 0 THEN
    RAISE EXCEPTION 'quantidade_invalida';
  END IF;

  v_unidade := COALESCE(NULLIF(btrim(p_unidade), ''), v_ci.unidade);
  v_qtd_compra := public.converter_unidade(p_qtd, v_unidade, v_ci.unidade);
  IF v_qtd_compra IS NULL THEN
    RAISE EXCEPTION 'unidade_invalida: % -> %', v_unidade, v_ci.unidade;
  END IF;

  -- Fator de compra -> unidade base: métrico, cadastro comprovado ou explícito.
  v_fator := public.converter_unidade(1, v_ci.unidade, v_ins.unidade_base);
  IF v_fator IS NULL THEN
    SELECT c.fator_para_base INTO v_fator
      FROM public.insumo_conversoes c
     WHERE c.insumo_id = v_ins.id
       AND c.unidade_compra = v_ci.unidade
       AND c.comprovado = true;
  END IF;
  IF v_fator IS NULL AND p_fator_conversao IS NOT NULL AND p_fator_conversao > 0 THEN
    v_fator := p_fator_conversao;
  END IF;
  IF v_fator IS NULL OR v_fator <= 0 THEN
    RAISE EXCEPTION 'conversao_nao_comprovada: informe fator para % -> %',
      v_ci.unidade, v_ins.unidade_base;
  END IF;

  v_base := v_qtd_compra * v_fator;
  IF v_base <= 0 THEN
    RAISE EXCEPTION 'quantidade_invalida';
  END IF;

  v_bruto := v_qtd_compra * v_ci.custo_unitario;
  v_liquido := v_bruto - v_desconto + v_despesas;
  IF v_liquido < 0 THEN
    RAISE EXCEPTION 'valor_liquido_invalido';
  END IF;
  v_custo_base := v_liquido / v_base;
  v_status := CASE WHEN p_custo_confirmado THEN 'confirmado' ELSE 'estimado' END;

  -- Sem excesso, como na 0083.
  IF v_ci.quantidade_recebida + v_qtd_compra > v_ci.quantidade + 0.0005 THEN
    RAISE EXCEPTION 'recebimento_acima_do_pedido';
  END IF;

  INSERT INTO public.insumo_lotes (
    insumo_id, quantidade, restante, custo_unitario, custo_status,
    validade, fornecedor_id, compra_id, valor_bruto, desconto, despesas,
    documento, data_aquisicao, chave_idempotencia
  ) VALUES (
    v_ins.id, v_base, v_base, v_custo_base, v_status,
    p_validade, v_compra.fornecedor_id, v_compra.id, v_bruto, v_desconto, v_despesas,
    NULLIF(btrim(COALESCE(p_documento, '')), ''), CURRENT_DATE, p_chave_idempotencia
  ) RETURNING id INTO v_lote_id;

  v_novo_custo := CASE
    WHEN v_ins.estoque_atual > 0
      THEN (v_ins.estoque_atual * v_ins.custo_medio + v_base * v_custo_base)
           / (v_ins.estoque_atual + v_base)
    ELSE v_custo_base
  END;

  UPDATE public.insumos
     SET estoque_atual = estoque_atual + v_base,
         custo_medio = v_novo_custo,
         custo_informado = true,
         updated_at = now()
   WHERE id = v_ins.id;

  INSERT INTO public.insumo_movimentacoes (
    insumo_id, tipo, quantidade, saldo_antes, saldo_depois,
    custo, custo_unitario, custo_status, lote_id, referencia, usuario
  ) VALUES (
    v_ins.id, 'entrada', v_base, v_ins.estoque_atual, v_ins.estoque_atual + v_base,
    v_liquido, v_custo_base, v_status, v_lote_id,
    'compra:' || v_compra.id::text, v_uid
  );

  UPDATE public.compra_itens
     SET quantidade_recebida = quantidade_recebida + v_qtd_compra
   WHERE id = p_item_id;

  SELECT COALESCE(SUM(quantidade), 0), COALESCE(SUM(quantidade_recebida), 0)
    INTO v_tot_ped, v_tot_rec
    FROM public.compra_itens WHERE compra_id = v_compra.id;

  UPDATE public.compras
     SET status = CASE WHEN v_tot_rec >= v_tot_ped THEN 'recebida_total' ELSE 'recebida_parcial' END,
         recebida_em = now()
   WHERE id = v_compra.id;

  SELECT * INTO v_forn FROM public.fornecedores WHERE id = v_compra.fornecedor_id;
  INSERT INTO public.contas (tipo, descricao, categoria, fornecedor, valor, meio, status)
  VALUES ('pagar',
          'Compra ' || substring(v_compra.id::text, 1, 8) || ' — ' || v_ins.nome,
          'insumos',
          COALESCE(v_forn.nome, ''),
          v_liquido,
          'outro',
          'pendente');

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (v_uid, 'compra_recebida_custo',
          v_ins.nome || ' +' || v_base::text || v_ins.unidade_base ||
          ' · custo ' || v_custo_base::text || ' (' || v_status || ')');

  RETURN jsonb_build_object(
    'status', 'recebido',
    'lote_id', v_lote_id,
    'quantidade_base', v_base,
    'custo_unitario_base', v_custo_base,
    'valor_liquido', v_liquido,
    'custo_status', v_status,
    'fator_conversao', v_fator
  );
END;
$$;

COMMENT ON FUNCTION public.receber_compra_item_detalhado(uuid, numeric, text, date, uuid, numeric, numeric, numeric, text, boolean) IS
  'E02.12.4.1: recebimento com conversão comprovada, desconto/despesas e custo histórico por lote. Idempotente pela chave do lote.';

-- =============================================
-- 6. Unificação: consumo do pedido passa pela rotina FEFO com custo
--    (e respeita fichas cuja baixa ocorre na fabricação)
-- =============================================
CREATE OR REPLACE FUNCTION public.consumir_insumos_pedido(p_pedido_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item record;
  v_ficha record;
  v_fi record;
  v_qtd numeric;
  v_n integer := 0;
BEGIN
  IF NOT ((auth.jwt() ->> 'role') = 'service_role'
      OR public.has_role(auth.uid(),'admin')
      OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao')) THEN
    RAISE EXCEPTION 'sem_permissao_consumo';
  END IF;

  IF EXISTS (SELECT 1 FROM public.insumo_movimentacoes
             WHERE tipo = 'consumo' AND referencia = p_pedido_id::text) THEN
    RETURN 'ja consumido';
  END IF;

  FOR v_item IN
    SELECT produto_id, quantidade FROM public.pedido_itens
    WHERE pedido_id = p_pedido_id AND produto_id IS NOT NULL
  LOOP
    SELECT * INTO v_ficha FROM public.fichas_tecnicas WHERE produto_id = v_item.produto_id;
    IF NOT FOUND THEN
      CONTINUE;
    END IF;
    -- Ficha com baixa na fabricação não consome de novo na fritura/forno.
    IF v_ficha.origem_consumo = 'por_fabricacao' OR v_ficha.origem_consumo = 'nao_aplicavel' THEN
      CONTINUE;
    END IF;

    FOR v_fi IN
      SELECT fi.quantidade, fi.unidade, fi.insumo_id, i.unidade_base
      FROM public.ficha_itens fi JOIN public.insumos i ON i.id = fi.insumo_id
      WHERE fi.ficha_id = v_ficha.id
    LOOP
      IF COALESCE(v_ficha.por_cento, false) THEN
        v_qtd := v_item.quantidade / 100.0 * v_fi.quantidade;
      ELSE
        v_qtd := v_item.quantidade * v_fi.quantidade;
      END IF;
      v_qtd := public.converter_unidade(v_qtd, v_fi.unidade, v_fi.unidade_base);
      IF v_qtd IS NULL OR v_qtd <= 0 THEN
        CONTINUE;
      END IF;
      v_qtd := v_qtd * (1 + COALESCE(v_ficha.perda_pct, 0) / 100.0);

      PERFORM public.consumir_insumo_fefo(
        v_fi.insumo_id, v_qtd, p_pedido_id::text, auth.uid(), NULL, NULL, 'consumo'
      );
      v_n := v_n + 1;
    END LOOP;
  END LOOP;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (auth.uid(), 'insumos_consumo',
          'pedido ' || p_pedido_id::text || ': ' || v_n::text || ' baixa(s) FEFO com custo');

  RETURN 'consumidos ' || v_n::text || ' itens de insumo';
END;
$$;

COMMENT ON FUNCTION public.consumir_insumos_pedido(uuid) IS
  'E02.12.4.1: baixa FEFO unificada com custo histórico. Fichas com origem_consumo=por_fabricacao não são baixadas novamente no preparo.';

COMMIT;

-- ============================================================================
-- REVERSÃO
-- 1. Parar a aplicação de usar receber_compra_item_detalhado e
--    consumir_insumo_fefo.
-- 2. Restaurar consumir_insumos_pedido para a versão da 0083 (reexecutar 0083).
-- 3. Exportar insumo_consumo_lote se houver histórico real.
-- 4. DROP FUNCTION public.consumir_insumos_pedido(uuid); (ou reexecutar 0083)
-- 5. DROP FUNCTION public.receber_compra_item_detalhado(...);
-- 6. DROP FUNCTION public.consumir_insumo_fefo(...);
-- 7. DROP TABLE public.insumo_consumo_lote;
-- 8. As colunas aditivas podem permanecer inertes; só remover depois que
--    nenhum código as ler. NUNCA apagar lotes/movimentações históricos.
-- ============================================================================
