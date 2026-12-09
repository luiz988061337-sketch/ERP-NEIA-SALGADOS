-- ============================================================================
-- 0158 — E02.12.4.1: custo histórico do lote fabricado e fabricação múltipla
-- transacional com consumo de insumos.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Estratégia:
--   * a criação dos lotes de produto acabado continua sendo a RPC 0148
--     (registrar_fabricacao_multipla), chamada DENTRO desta transação;
--   * esta migration adiciona a camada de custo: consome insumos via
--     consumir_insumo_fefo (uma única rotina FEFO) e grava
--     lote_fabricado_custo + lote_fabricado_origem;
--   * qualquer falha aborta o conjunto (fabricação + consumo + custo);
--   * replay da mesma chave não consome de novo (guarda por lote_fabricado_custo);
--   * ficha sem custo/rendimento gera status parcial/desconhecido — nunca zero
--     confirmado;
--   * a fritura/forno não baixa insumos já consumidos na fabricação, porque a
--     ficha marcada como origem_consumo='por_fabricacao' é ignorada por
--     consumir_insumos_pedido (0157).
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Preflight
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.lotes') IS NULL
     OR to_regclass('public.insumo_lotes') IS NULL
     OR to_regclass('public.fichas_tecnicas') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: 0023/0075 antes da 0158';
  END IF;
  IF to_regprocedure('public.registrar_fabricacao_multipla(jsonb, date, date, text, uuid, text, text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: registrar_fabricacao_multipla (0148)';
  END IF;
  IF to_regprocedure('public.consumir_insumo_fefo(uuid, numeric, text, uuid, uuid, uuid, text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: consumir_insumo_fefo (0157)';
  END IF;
  IF to_regprocedure('public.ficha_necessidades(uuid, numeric)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: ficha_necessidades (0156)';
  END IF;
END $$;

-- =============================================
-- 2. Custo do lote fabricado
-- =============================================
CREATE TABLE IF NOT EXISTS public.lote_fabricado_custo (
  lote_id          uuid PRIMARY KEY REFERENCES public.lotes(id) ON DELETE CASCADE,
  fabricacao_id    uuid NOT NULL,
  produto_id       uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  ficha_id         uuid REFERENCES public.fichas_tecnicas(id) ON DELETE SET NULL,
  ficha_versao     integer,
  produzido        integer NOT NULL CHECK (produzido > 0),
  custo_insumos    numeric(14,4) NOT NULL DEFAULT 0 CHECK (custo_insumos >= 0),
  custo_operacional numeric(14,4) NOT NULL DEFAULT 0 CHECK (custo_operacional >= 0),
  custo_total      numeric(14,4) CHECK (custo_total IS NULL OR custo_total >= 0),
  custo_unitario   numeric(14,6) CHECK (custo_unitario IS NULL OR custo_unitario >= 0),
  status           text NOT NULL CHECK (status IN ('confirmado','estimado','parcial','desconhecido')),
  status_rendimento text NOT NULL DEFAULT 'desconhecido'
                    CHECK (status_rendimento IN ('confirmado','estimado','desconhecido')),
  criterio_rateio  text,
  responsavel      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  composicao       jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lote_fabricado_custo_fabricacao_idx
  ON public.lote_fabricado_custo (fabricacao_id);
CREATE INDEX IF NOT EXISTS lote_fabricado_custo_produto_idx
  ON public.lote_fabricado_custo (produto_id);

CREATE TABLE IF NOT EXISTS public.lote_fabricado_origem (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id        uuid NOT NULL REFERENCES public.lote_fabricado_custo(lote_id)
                 ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  insumo_id      uuid NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
  lote_insumo_id uuid REFERENCES public.insumo_lotes(id) ON DELETE SET NULL,
  movimento_id   uuid REFERENCES public.insumo_movimentacoes(id) ON DELETE SET NULL,
  quantidade     numeric(14,4) NOT NULL CHECK (quantidade > 0),
  custo_unitario numeric(14,6),
  custo          numeric(14,4),
  custo_status   text NOT NULL DEFAULT 'desconhecido'
                 CHECK (custo_status IN ('confirmado','estimado','desconhecido')),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lote_fabricado_origem_lote_idx
  ON public.lote_fabricado_origem (lote_id);
CREATE INDEX IF NOT EXISTS lote_fabricado_origem_insumo_idx
  ON public.lote_fabricado_origem (insumo_id);
CREATE UNIQUE INDEX IF NOT EXISTS lote_fabricado_origem_chave
  ON public.lote_fabricado_origem (
    lote_id, insumo_id,
    COALESCE(lote_insumo_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

COMMENT ON TABLE public.lote_fabricado_custo IS
  'E02.12.4.1: custo histórico do lote fabricado (composição, origem dos insumos, versão da ficha, responsável e critério de rateio). Preço posterior não altera.';
COMMENT ON TABLE public.lote_fabricado_origem IS
  'E02.12.4.1: rastreabilidade insumo -> lote de insumo -> lote fabricado.';

-- =============================================
-- 3. Fabricação múltipla com custo (chama a 0148 e adiciona a camada de custo)
-- =============================================
CREATE OR REPLACE FUNCTION public.registrar_fabricacao_multipla_custo(
  p_lancamento jsonb,
  p_fabricacao date,
  p_validade date,
  p_codigo_base text,
  p_chave_idempotencia uuid,
  p_fingerprint text,
  p_observacao text DEFAULT NULL,
  p_custo_operacional numeric DEFAULT 0,
  p_custo_operacional_confirmado boolean DEFAULT false,
  p_criterio_rateio text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_base jsonb;
  v_lote record;
  v_lote_id uuid;
  v_quantidade integer;
  v_ficha record;
  v_status_rendimento text;
  v_necessidade record;
  v_consumo jsonb;
  v_alocacao jsonb;
  v_consumo_status text;
  v_tem_confirmado boolean;
  v_tem_estimado boolean;
  v_tem_parcial boolean;
  v_tem_desconhecido boolean;
  v_custo_insumos numeric;
  v_custo_operacional_total numeric := GREATEST(COALESCE(p_custo_operacional, 0), 0);
  v_custo_operacional_lote numeric;
  v_soma_quantidades integer := 0;
  v_status text;
  v_custo_total numeric;
  v_custo_unitario numeric;
  v_composicao jsonb := '[]'::jsonb;
  v_origens integer := 0;
  v_custos jsonb := '[]'::jsonb;
  v_existente record;
BEGIN
  IF NOT (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'producao')) THEN
    RAISE EXCEPTION 'sem_permissao: somente administradores e da producao registram fabricacao';
  END IF;

  -- 0148 cria lotes e grava a idempotência canônica da operação.
  v_base := public.registrar_fabricacao_multipla(
    p_lancamento, p_fabricacao, p_validade, p_codigo_base,
    p_chave_idempotencia, p_fingerprint, p_observacao
  );

  SELECT COALESCE(SUM((e->>'quantidade')::integer), 0)
    INTO v_soma_quantidades
    FROM jsonb_array_elements(p_lancamento) e
   WHERE (e->>'quantidade') ~ '^[0-9]+$'
     AND (e->>'quantidade')::integer > 0;

  FOR v_lote IN
    SELECT value AS item FROM jsonb_array_elements(v_base->'lotes') AS t(value)
  LOOP
    v_lote_id := (v_lote.item->>'lote_id')::uuid;
    v_quantidade := (v_lote.item->>'quantidade')::integer;
    -- Rateio operacional é calculado por lote, inclusive quando não há ficha,
    -- para que o valor exibido e o persistido sejam o mesmo.
    v_custo_operacional_lote := CASE
      WHEN v_soma_quantidades > 0
        THEN v_custo_operacional_total * v_quantidade / v_soma_quantidades
      ELSE 0
    END;

    SELECT f.id, f.versao_atual, f.status_rendimento, f.origem_consumo
      INTO v_ficha
      FROM public.lotes l
      JOIN public.fichas_tecnicas f ON f.produto_id = l.produto_id
     WHERE l.id = v_lote_id;

    -- Replay: se o custo já foi gravado, não consome de novo.
    SELECT * INTO v_existente FROM public.lote_fabricado_custo WHERE lote_id = v_lote_id;
    IF FOUND THEN
      v_custos := v_custos || jsonb_build_array(jsonb_build_object(
        'lote_id', v_lote_id,
        'status', v_existente.status,
        'custo_total', v_existente.custo_total,
        'custo_unitario', v_existente.custo_unitario
      ));
      CONTINUE;
    END IF;

    v_custo_insumos := 0;
    v_tem_confirmado := false;
    v_tem_estimado := false;
    v_tem_parcial := false;
    v_tem_desconhecido := false;
    v_composicao := '[]'::jsonb;

    IF v_ficha.id IS NULL OR COALESCE(v_ficha.origem_consumo, '') <> 'por_fabricacao' THEN
      -- Sem baixa na fabricação: custo histórico do lote fica desconhecido.
      -- Não se inventa custo nem se reutiliza o custo de reposição como CMV.
      v_status := 'desconhecido';
      v_status_rendimento := COALESCE(v_ficha.status_rendimento, 'desconhecido');
      v_custo_total := NULL;
      v_custo_unitario := NULL;
    ELSE
      v_status_rendimento := v_ficha.status_rendimento;

      FOR v_necessidade IN
        SELECT fn.insumo_id, SUM(fn.quantidade_base) AS quantidade_base,
               bool_or(fn.status <> 'ok') AS incompativel
          FROM public.ficha_necessidades(v_ficha.id, v_quantidade) fn
         WHERE fn.insumo_id IS NOT NULL
         GROUP BY fn.insumo_id
      LOOP
        IF v_necessidade.incompativel OR v_necessidade.quantidade_base IS NULL
           OR v_necessidade.quantidade_base <= 0 THEN
          v_tem_desconhecido := true;
          v_composicao := v_composicao || jsonb_build_array(jsonb_build_object(
            'insumo_id', v_necessidade.insumo_id,
            'status', 'unidade_incompativel'
          ));
          CONTINUE;
        END IF;

        v_consumo := public.consumir_insumo_fefo(
          v_necessidade.insumo_id,
          v_necessidade.quantidade_base,
          'lote:' || v_lote_id::text,
          v_uid,
          NULL,
          v_lote_id,
          'consumo'
        );

        v_consumo_status := v_consumo->>'custo_status';
        IF v_consumo_status = 'confirmado' THEN
          v_tem_confirmado := true;
        ELSIF v_consumo_status = 'estimado' THEN
          v_tem_estimado := true;
        ELSIF v_consumo_status = 'parcial' THEN
          v_tem_parcial := true;
        ELSE
          v_tem_desconhecido := true;
        END IF;

        v_custo_insumos := v_custo_insumos + COALESCE((v_consumo->>'custo_total')::numeric, 0);
        v_composicao := v_composicao || jsonb_build_array(jsonb_build_object(
          'insumo_id', v_necessidade.insumo_id,
          'quantidade', v_necessidade.quantidade_base,
          'custo', COALESCE((v_consumo->>'custo_total')::numeric, 0),
          'status', v_consumo_status
        ));

        FOR v_alocacao IN SELECT jsonb_array_elements(v_consumo->'alocacoes')
        LOOP
          INSERT INTO public.lote_fabricado_origem (
            lote_id, insumo_id, lote_insumo_id, movimento_id,
            quantidade, custo_unitario, custo, custo_status
          ) VALUES (
            v_lote_id, v_necessidade.insumo_id,
            (v_alocacao->>'lote_id')::uuid,
            (v_consumo->>'movimento_id')::uuid,
            (v_alocacao->>'quantidade')::numeric,
            NULLIF((v_alocacao->>'custo_unitario')::numeric, 0),
            COALESCE((v_alocacao->>'custo')::numeric, 0),
            COALESCE(v_alocacao->>'custo_status', 'desconhecido')
          );
          v_origens := v_origens + 1;
        END LOOP;
      END LOOP;

      IF jsonb_array_length(v_composicao) = 0 THEN
        -- Ficha sem insumos expandidos: custo não é conhecido, não é zero.
        v_tem_desconhecido := true;
      END IF;

      IF v_tem_desconhecido AND (v_tem_confirmado OR v_tem_estimado OR v_tem_parcial) THEN
        v_status := 'parcial';
      ELSIF v_tem_parcial THEN
        v_status := 'parcial';
      ELSIF v_tem_desconhecido THEN
        v_status := 'desconhecido';
      ELSIF v_tem_estimado THEN
        v_status := 'estimado';
      ELSE
        v_status := 'confirmado';
      END IF;

      -- Rendimento desconhecido/estimado rebaixa o status (nunca confirma).
      IF v_status = 'confirmado' AND v_status_rendimento <> 'confirmado' THEN
        v_status := CASE WHEN v_status_rendimento = 'estimado' THEN 'estimado' ELSE 'parcial' END;
      END IF;

      IF v_custo_operacional_lote > 0 AND NOT COALESCE(p_custo_operacional_confirmado, false)
         AND v_status = 'confirmado' THEN
        v_status := 'estimado';
      END IF;

      IF v_status = 'desconhecido' THEN
        v_custo_total := NULL;
        v_custo_unitario := NULL;
      ELSE
        v_custo_total := v_custo_insumos + v_custo_operacional_lote;
        v_custo_unitario := CASE WHEN v_quantidade > 0
          THEN v_custo_total / v_quantidade ELSE NULL END;
      END IF;
    END IF;

    INSERT INTO public.lote_fabricado_custo (
      lote_id, fabricacao_id, produto_id, ficha_id, ficha_versao, produzido,
      custo_insumos, custo_operacional, custo_total, custo_unitario, status,
      status_rendimento, criterio_rateio, responsavel, composicao
    ) VALUES (
      v_lote_id, p_chave_idempotencia,
      (SELECT l.produto_id FROM public.lotes l WHERE l.id = v_lote_id),
      v_ficha.id, v_ficha.versao_atual, v_quantidade,
      v_custo_insumos,
      v_custo_operacional_lote,
      v_custo_total, v_custo_unitario, v_status,
      COALESCE(v_status_rendimento, 'desconhecido'),
      NULLIF(btrim(COALESCE(p_criterio_rateio, '')), ''),
      v_uid, v_composicao
    );

    v_custos := v_custos || jsonb_build_array(jsonb_build_object(
      'lote_id', v_lote_id,
      'status', v_status,
      'custo_insumos', v_custo_insumos,
      'custo_operacional', v_custo_operacional_lote,
      'custo_total', v_custo_total,
      'custo_unitario', v_custo_unitario
    ));
  END LOOP;

  RETURN jsonb_build_object(
    'status', 'registrado',
    'tipo', 'fabricacao_multipla_custo',
    'fabricacao_id', p_chave_idempotencia,
    'lotes', v_base->'lotes',
    'custos', v_custos
  );
END;
$$;

COMMENT ON FUNCTION public.registrar_fabricacao_multipla_custo(jsonb, date, date, text, uuid, text, text, numeric, boolean, text) IS
  'E02.12.4.1: confirmação única (lotes + consumo FEFO + custo histórico) com idempotência da 0148. Replay não consome de novo.';

-- =============================================
-- 4. Consumo em fabricação e a ordem de bloqueio
-- =============================================
-- A função 0148 já bloqueia produtos na ordem canônica. O consumo FEFO trava
-- insumos e lotes por insumo. Chamadas concorrentes do mesmo insumo podem
-- aguardar; não há segunda rotina de baixa.

COMMIT;

-- ============================================================================
-- REVERSÃO
-- 1. Parar de usar registrar_fabricacao_multipla_custo.
-- 2. Exportar lote_fabricado_custo/lote_fabricado_origem se houver dados reais.
-- 3. DROP FUNCTION public.registrar_fabricacao_multipla_custo(...);
-- 4. DROP TABLE public.lote_fabricado_origem, public.lote_fabricado_custo;
-- 5. Reverter origem_consumo para 'por_pedido' nas fichas que foram migradas,
--    com autorização do proprietário. NÃO apagar movimentações já gravadas.
-- ============================================================================
