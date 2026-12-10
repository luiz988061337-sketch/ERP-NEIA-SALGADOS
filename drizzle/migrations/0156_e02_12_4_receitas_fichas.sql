-- ============================================================================
-- 0156 — E02.12.4.1: persistência de receitas-base, componentes e versões de
-- ficha técnica.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Objetivo: transformar em persistência os contratos já testados em
-- src/lib/receitas-base.ts e src/lib/fichas.ts, sem:
--   * recriar fichas técnicas existentes (ficha_itens permanece canônica);
--   * excluir tabelas/colunas legadas;
--   * transformar rendimento/custo desconhecido em zero confirmado;
--   * criar cadastro paralelo de insumos.
--
-- Regras:
--   * receitas-base reutilizáveis (massa, recheio, etc.) com rendimento e
--     status explícito (confirmado | estimado | desconhecido);
--   * componentes podem ser insumo OU sub-receita (XOR), com prevenção de
--     ciclos por trigger recursivo;
--   * ficha_componentes espelha ficha_itens e permite sub-receita na ficha;
--   * ficha_versoes guarda snapshot JSON por versão, com responsável e motivo;
--   * insumo_conversoes guarda fator compra -> unidade base comprovado;
--   * backfill idempotente apenas de ficha_itens -> ficha_componentes e do
--     snapshot da versão corrente. Nenhum histórico é inventado.
--
-- Reversão: ver rodapé. Nada é removido de tabelas legadas nesta migration.
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Preflight — dependências obrigatórias
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.insumos') IS NULL
     OR to_regclass('public.fichas_tecnicas') IS NULL
     OR to_regclass('public.ficha_itens') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0075 (insumos/fichas_tecnicas/ficha_itens) antes da 0156';
  END IF;
  IF to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: has_role (0003/0011)';
  END IF;
END $$;

-- =============================================
-- 2. Colunas de confirmação explícita (nunca "0 = confirmado")
-- =============================================
ALTER TABLE public.insumos
  ADD COLUMN IF NOT EXISTS custo_informado boolean NOT NULL DEFAULT false;

-- Backfill conservador: só marca como informado o que já tem custo > 0.
-- Não promove 0 a custo confirmado.
UPDATE public.insumos
   SET custo_informado = true
 WHERE custo_medio > 0
   AND custo_informado = false;

ALTER TABLE public.fichas_tecnicas
  ADD COLUMN IF NOT EXISTS status_rendimento text NOT NULL DEFAULT 'desconhecido',
  ADD COLUMN IF NOT EXISTS versao_atual integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS origem_consumo text NOT NULL DEFAULT 'por_pedido';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'fichas_tecnicas_status_rendimento_check'
       AND conrelid = 'public.fichas_tecnicas'::regclass
  ) THEN
    ALTER TABLE public.fichas_tecnicas
      ADD CONSTRAINT fichas_tecnicas_status_rendimento_check
      CHECK (status_rendimento IN ('confirmado','estimado','desconhecido'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'fichas_tecnicas_origem_consumo_check'
       AND conrelid = 'public.fichas_tecnicas'::regclass
  ) THEN
    ALTER TABLE public.fichas_tecnicas
      ADD CONSTRAINT fichas_tecnicas_origem_consumo_check
      CHECK (origem_consumo IN ('por_pedido','por_fabricacao','nao_aplicavel'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'fichas_tecnicas_versao_atual_check'
       AND conrelid = 'public.fichas_tecnicas'::regclass
  ) THEN
    ALTER TABLE public.fichas_tecnicas
      ADD CONSTRAINT fichas_tecnicas_versao_atual_check
      CHECK (versao_atual > 0);
  END IF;
END $$;

COMMENT ON COLUMN public.fichas_tecnicas.status_rendimento IS
  'E02.12.4.1: confirmado | estimado | desconhecido. Default desconhecido; rendimento 1 nunca é presumido confirmado.';
COMMENT ON COLUMN public.fichas_tecnicas.origem_consumo IS
  'E02.12.4.1: por_pedido (comportamento 0075/0083), por_fabricacao (baixa no lote fabricado) ou nao_aplicavel.';
COMMENT ON COLUMN public.fichas_tecnicas.versao_atual IS
  'E02.12.4.1: versão corrente da ficha; snapshots em ficha_versoes.';

-- =============================================
-- 3. Receitas-base reutilizáveis
-- =============================================
CREATE TABLE IF NOT EXISTS public.receitas_base (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome               text NOT NULL,
  tipo               text NOT NULL DEFAULT 'massa'
                     CHECK (tipo IN ('massa','recheio','cobertura','outro')),
  rendimento         numeric(14,4) NOT NULL DEFAULT 1 CHECK (rendimento > 0),
  unidade_rendimento text NOT NULL DEFAULT 'un'
                     CHECK (unidade_rendimento IN ('g','kg','ml','l','un')),
  status_rendimento  text NOT NULL DEFAULT 'desconhecido'
                     CHECK (status_rendimento IN ('confirmado','estimado','desconhecido')),
  perda_pct          numeric(5,2) NOT NULL DEFAULT 0
                     CHECK (perda_pct >= 0 AND perda_pct <= 100),
  ativo              boolean NOT NULL DEFAULT true,
  observacao         text NOT NULL DEFAULT '',
  criado_por         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS receitas_base_ativo_idx ON public.receitas_base (ativo) WHERE ativo;
CREATE INDEX IF NOT EXISTS receitas_base_nome_idx ON public.receitas_base (nome);

CREATE TABLE IF NOT EXISTS public.receita_componentes (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receita_id             uuid NOT NULL REFERENCES public.receitas_base(id) ON DELETE CASCADE,
  tipo_componente        text NOT NULL CHECK (tipo_componente IN ('insumo','receita')),
  insumo_id              uuid REFERENCES public.insumos(id) ON DELETE RESTRICT,
  componente_receita_id  uuid REFERENCES public.receitas_base(id) ON DELETE RESTRICT,
  quantidade             numeric(14,4) NOT NULL CHECK (quantidade > 0),
  unidade                text NOT NULL DEFAULT 'g'
                         CHECK (unidade IN ('g','kg','ml','l','un')),
  observacao             text NOT NULL DEFAULT '',
  created_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT receita_componentes_xor CHECK (
    (tipo_componente = 'insumo' AND insumo_id IS NOT NULL AND componente_receita_id IS NULL)
    OR
    (tipo_componente = 'receita' AND componente_receita_id IS NOT NULL AND insumo_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS receita_componentes_receita_idx
  ON public.receita_componentes (receita_id);
CREATE INDEX IF NOT EXISTS receita_componentes_insumo_idx
  ON public.receita_componentes (insumo_id) WHERE insumo_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS receita_componentes_insumo_key
  ON public.receita_componentes (receita_id, insumo_id) WHERE insumo_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS receita_componentes_receita_key
  ON public.receita_componentes (receita_id, componente_receita_id)
  WHERE componente_receita_id IS NOT NULL;

COMMENT ON TABLE public.receitas_base IS
  'E02.12.4.1: receita reutilizável (massa/recheio). Rendimento e status explícitos; desconhecido não é 1 confirmado.';
COMMENT ON TABLE public.receita_componentes IS
  'E02.12.4.1: componentes de uma receita (insumo XOR sub-receita). Ciclos bloqueados por trigger.';

-- Componentes na ficha técnica (aditivo; ficha_itens permanece para leitura)
CREATE TABLE IF NOT EXISTS public.ficha_componentes (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ficha_id        uuid NOT NULL REFERENCES public.fichas_tecnicas(id) ON DELETE CASCADE,
  tipo_componente text NOT NULL CHECK (tipo_componente IN ('insumo','receita')),
  insumo_id       uuid REFERENCES public.insumos(id) ON DELETE RESTRICT,
  receita_id      uuid REFERENCES public.receitas_base(id) ON DELETE RESTRICT,
  quantidade      numeric(14,4) NOT NULL CHECK (quantidade > 0),
  unidade         text NOT NULL DEFAULT 'g'
                  CHECK (unidade IN ('g','kg','ml','l','un')),
  origem          text NOT NULL DEFAULT 'manual'
                  CHECK (origem IN ('manual','backfill_ficha_itens')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ficha_componentes_xor CHECK (
    (tipo_componente = 'insumo' AND insumo_id IS NOT NULL AND receita_id IS NULL)
    OR
    (tipo_componente = 'receita' AND receita_id IS NOT NULL AND insumo_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS ficha_componentes_ficha_idx
  ON public.ficha_componentes (ficha_id);
CREATE UNIQUE INDEX IF NOT EXISTS ficha_componentes_insumo_key
  ON public.ficha_componentes (ficha_id, insumo_id) WHERE insumo_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ficha_componentes_receita_key
  ON public.ficha_componentes (ficha_id, receita_id) WHERE receita_id IS NOT NULL;

COMMENT ON TABLE public.ficha_componentes IS
  'E02.12.4.1: composição da ficha (insumo XOR sub-receita). Espelha ficha_itens no backfill; ficha_itens não é alterada.';

-- =============================================
-- 4. Versões de ficha (snapshot auditável)
-- =============================================
CREATE TABLE IF NOT EXISTS public.ficha_versoes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ficha_id   uuid NOT NULL REFERENCES public.fichas_tecnicas(id) ON DELETE CASCADE,
  versao     integer NOT NULL CHECK (versao > 0),
  snapshot   jsonb NOT NULL,
  motivo     text NOT NULL DEFAULT '',
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ficha_id, versao)
);
CREATE INDEX IF NOT EXISTS ficha_versoes_ficha_idx ON public.ficha_versoes (ficha_id);

COMMENT ON TABLE public.ficha_versoes IS
  'E02.12.4.1: snapshot imutável da ficha por versão (ficha + componentes). Versão não é reescrita; nova alteração gera nova versão.';

-- =============================================
-- 5. Conversões comprovadas por insumo
-- =============================================
CREATE TABLE IF NOT EXISTS public.insumo_conversoes (
  insumo_id       uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  unidade_compra  text NOT NULL CHECK (unidade_compra IN ('g','kg','ml','l','un','cx','pct','dz','fd')),
  fator_para_base numeric(14,6) NOT NULL CHECK (fator_para_base > 0),
  comprovado      boolean NOT NULL DEFAULT false,
  observacao      text NOT NULL DEFAULT '',
  criado_por      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (insumo_id, unidade_compra)
);

COMMENT ON TABLE public.insumo_conversoes IS
  'E02.12.4.1: fator comprovado compra -> unidade base (ex.: 1 cx = 12 un). Sem fator comprovado a conversão falha fechada.';

-- =============================================
-- 5b. Espelhamento legado: ficha_itens -> ficha_componentes
-- A UI atual grava ficha_itens. Para que a nova composição não fique obsoleta,
-- o trigger abaixo espelha SOMENTE as linhas criadas pelo backfill
-- (origem = 'backfill_ficha_itens'); linhas 'manual' são da nova UI e não são
-- tocadas. ficha_itens continua sendo a fonte legada, sem reescrita.
-- =============================================
CREATE OR REPLACE FUNCTION public.ficha_itens_espelhar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.ficha_componentes
     WHERE ficha_id = OLD.ficha_id
       AND insumo_id = OLD.insumo_id
       AND origem = 'backfill_ficha_itens';
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.insumo_id <> NEW.insumo_id THEN
    DELETE FROM public.ficha_componentes
     WHERE ficha_id = OLD.ficha_id
       AND insumo_id = OLD.insumo_id
       AND origem = 'backfill_ficha_itens';
  END IF;

  INSERT INTO public.ficha_componentes
    (ficha_id, tipo_componente, insumo_id, quantidade, unidade, origem)
  VALUES
    (NEW.ficha_id, 'insumo', NEW.insumo_id, NEW.quantidade, NEW.unidade,
     'backfill_ficha_itens')
  ON CONFLICT (ficha_id, insumo_id) WHERE insumo_id IS NOT NULL
  DO UPDATE SET quantidade = EXCLUDED.quantidade, unidade = EXCLUDED.unidade
   WHERE public.ficha_componentes.origem = 'backfill_ficha_itens';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ficha_itens_espelhar ON public.ficha_itens;
CREATE TRIGGER trg_ficha_itens_espelhar
  AFTER INSERT OR UPDATE OR DELETE ON public.ficha_itens
  FOR EACH ROW EXECUTE FUNCTION public.ficha_itens_espelhar();

-- =============================================
-- 6. Prevenção de ciclos (receita -> receita)
-- =============================================
CREATE OR REPLACE FUNCTION public.receita_gera_ciclo(
  p_receita_id uuid,
  p_componente_receita_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH RECURSIVE caminho(id, visitados) AS (
    SELECT p_componente_receita_id, ARRAY[p_componente_receita_id]
    UNION ALL
    SELECT rc.componente_receita_id, c.visitados || rc.componente_receita_id
      FROM caminho c
      JOIN public.receita_componentes rc ON rc.receita_id = c.id
     WHERE rc.componente_receita_id IS NOT NULL
       AND NOT (rc.componente_receita_id = ANY (c.visitados))
  )
  SELECT EXISTS (SELECT 1 FROM caminho WHERE id = p_receita_id);
$$;

CREATE OR REPLACE FUNCTION public.receita_componentes_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.componente_receita_id IS NOT NULL THEN
    IF NEW.componente_receita_id = NEW.receita_id
       OR public.receita_gera_ciclo(NEW.receita_id, NEW.componente_receita_id) THEN
      RAISE EXCEPTION 'receita_ciclo: a receita % não pode depender de si mesma',
        NEW.receita_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_receita_componentes_ciclo ON public.receita_componentes;
CREATE TRIGGER trg_receita_componentes_ciclo
  BEFORE INSERT OR UPDATE ON public.receita_componentes
  FOR EACH ROW EXECUTE FUNCTION public.receita_componentes_guard();

-- =============================================
-- 7. Expansão de necessidades (receita e ficha) — usada pela fabricação
-- =============================================
-- Retorna, por insumo, a quantidade na unidade base já com a perda da receita.
-- `p_quantidade` é quantas unidades do rendimento da receita serão usadas.
CREATE OR REPLACE FUNCTION public.receita_necessidades(
  p_receita_id uuid,
  p_quantidade numeric,
  p_profundidade integer DEFAULT 0,
  p_visitadas uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS TABLE (insumo_id uuid, quantidade_base numeric, status text)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_rec record;
  v_comp record;
  v_fator numeric;
  v_base numeric;
  v_sub record;
BEGIN
  IF p_profundidade > 10 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'profundidade_excedida'::text;
    RETURN;
  END IF;
  IF p_receita_id = ANY (p_visitadas) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'ciclo'::text;
    RETURN;
  END IF;

  SELECT rb.rendimento, rb.perda_pct, rb.status_rendimento INTO v_rec
    FROM public.receitas_base rb WHERE rb.id = p_receita_id;
  IF NOT FOUND OR v_rec.rendimento IS NULL OR v_rec.rendimento <= 0 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'receita_invalida'::text;
    RETURN;
  END IF;

  IF v_rec.status_rendimento = 'desconhecido' THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'rendimento_ausente'::text;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.receita_componentes WHERE receita_id = p_receita_id) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'receita_sem_componentes'::text;
    RETURN;
  END IF;

  v_fator := (p_quantidade / v_rec.rendimento) * (1 + COALESCE(v_rec.perda_pct, 0) / 100.0);

  FOR v_comp IN
    SELECT rc.tipo_componente, rc.insumo_id, rc.componente_receita_id, rc.quantidade, rc.unidade,
           i.unidade_base
      FROM public.receita_componentes rc
      LEFT JOIN public.insumos i ON i.id = rc.insumo_id
     WHERE rc.receita_id = p_receita_id
  LOOP
    IF v_comp.tipo_componente = 'insumo' THEN
      v_base := public.converter_unidade(v_comp.quantidade, v_comp.unidade, v_comp.unidade_base);
      IF v_base IS NULL THEN
        RETURN QUERY SELECT v_comp.insumo_id, NULL::numeric, 'unidade_incompativel'::text;
      ELSE
        RETURN QUERY SELECT v_comp.insumo_id, v_base * v_fator, 'ok'::text;
      END IF;
    ELSE
      FOR v_sub IN
        SELECT * FROM public.receita_necessidades(
          v_comp.componente_receita_id,
          p_quantidade * v_comp.quantidade / GREATEST(v_rec.rendimento, 0.0001),
          p_profundidade + 1,
          p_visitadas || p_receita_id
        )
      LOOP
        RETURN QUERY SELECT v_sub.insumo_id, v_sub.quantidade_base, v_sub.status;
      END LOOP;
    END IF;
  END LOOP;
END;
$$;

-- Necessidade por unidade de produto (ficha), com por_cento/perda aplicados.
CREATE OR REPLACE FUNCTION public.ficha_necessidades(
  p_ficha_id uuid,
  p_quantidade_produto numeric
)
RETURNS TABLE (insumo_id uuid, quantidade_base numeric, status text)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_ficha record;
  v_comp record;
  v_base numeric;
  v_fator numeric;
  v_sub record;
BEGIN
  SELECT f.rendimento, f.perda_pct, f.por_cento INTO v_ficha
    FROM public.fichas_tecnicas f WHERE f.id = p_ficha_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::uuid, NULL::numeric, 'ficha_invalida'::text;
    RETURN;
  END IF;

  v_fator := COALESCE(p_quantidade_produto, 0) * (1 + COALESCE(v_ficha.perda_pct, 0) / 100.0);
  IF COALESCE(v_ficha.por_cento, false) THEN
    v_fator := v_fator / 100.0;
  END IF;

  -- Fallback de compatibilidade: ficha ainda sem componentes espelhados.
  IF NOT EXISTS (SELECT 1 FROM public.ficha_componentes c WHERE c.ficha_id = p_ficha_id) THEN
    FOR v_comp IN
      SELECT fi.quantidade, fi.unidade, fi.insumo_id, i.unidade_base
        FROM public.ficha_itens fi
        JOIN public.insumos i ON i.id = fi.insumo_id
       WHERE fi.ficha_id = p_ficha_id
    LOOP
      v_base := public.converter_unidade(v_comp.quantidade, v_comp.unidade, v_comp.unidade_base);
      IF v_base IS NULL THEN
        RETURN QUERY SELECT v_comp.insumo_id, NULL::numeric, 'unidade_incompativel'::text;
      ELSE
        RETURN QUERY SELECT v_comp.insumo_id, v_base * v_fator, 'ok'::text;
      END IF;
    END LOOP;
    RETURN;
  END IF;

  FOR v_comp IN
    SELECT c.tipo_componente, c.insumo_id, c.receita_id, c.quantidade, c.unidade,
           i.unidade_base
      FROM public.ficha_componentes c
      LEFT JOIN public.insumos i ON i.id = c.insumo_id
     WHERE c.ficha_id = p_ficha_id
  LOOP
    IF v_comp.tipo_componente = 'insumo' THEN
      v_base := public.converter_unidade(v_comp.quantidade, v_comp.unidade, v_comp.unidade_base);
      IF v_base IS NULL THEN
        RETURN QUERY SELECT v_comp.insumo_id, NULL::numeric, 'unidade_incompativel'::text;
      ELSE
        RETURN QUERY SELECT v_comp.insumo_id, v_base * v_fator, 'ok'::text;
      END IF;
    ELSE
      FOR v_sub IN
        SELECT * FROM public.receita_necessidades(
          v_comp.receita_id,
          COALESCE(p_quantidade_produto, 0) * v_comp.quantidade,
          0,
          ARRAY[]::uuid[]
        )
      LOOP
        IF v_sub.status = 'ok' THEN
          RETURN QUERY SELECT v_sub.insumo_id, v_sub.quantidade_base * (1 + COALESCE(v_ficha.perda_pct, 0) / 100.0)
            * CASE WHEN COALESCE(v_ficha.por_cento, false) THEN 1.0 / 100.0 ELSE 1.0 END,
            v_sub.status;
        ELSE
          RETURN QUERY SELECT v_sub.insumo_id, v_sub.quantidade_base, v_sub.status;
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION public.ficha_necessidades(uuid, numeric) IS
  'E02.12.4.1: necessidade de insumos por quantidade de produto, expandindo sub-receitas proporcionalmente. Falha fechada em unidade incompatível.';

-- =============================================
-- 8. Versão da ficha (snapshot antes de alterar)
-- =============================================
CREATE OR REPLACE FUNCTION public.registrar_versao_ficha(
  p_ficha_id uuid,
  p_motivo text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ficha public.fichas_tecnicas;
  v_versao integer;
  v_snapshot jsonb;
  v_inseriu boolean := false;
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'financeiro')) THEN
    RAISE EXCEPTION 'sem_permissao: somente admin/financeiro versionam ficha';
  END IF;

  SELECT * INTO v_ficha FROM public.fichas_tecnicas WHERE id = p_ficha_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ficha_nao_encontrada';
  END IF;
  v_versao := v_ficha.versao_atual;

  SELECT jsonb_build_object(
    'ficha_id', v_ficha.id,
    'produto_id', v_ficha.produto_id,
    'rendimento', v_ficha.rendimento,
    'status_rendimento', v_ficha.status_rendimento,
    'perda_pct', v_ficha.perda_pct,
    'por_cento', v_ficha.por_cento,
    'origem_consumo', v_ficha.origem_consumo,
    'versao', v_versao,
    'itens', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'tipo', c.tipo_componente,
        'insumo_id', c.insumo_id,
        'receita_id', c.receita_id,
        'quantidade', c.quantidade,
        'unidade', c.unidade
      ) ORDER BY c.created_at, c.id)
      FROM public.ficha_componentes c WHERE c.ficha_id = v_ficha.id
    ), '[]'::jsonb)
  ) INTO v_snapshot;

  INSERT INTO public.ficha_versoes (ficha_id, versao, snapshot, motivo, criado_por)
  VALUES (v_ficha.id, v_versao, v_snapshot, COALESCE(p_motivo, ''), v_uid)
  ON CONFLICT (ficha_id, versao) DO NOTHING;
  v_inseriu := FOUND;

  IF v_inseriu THEN
    UPDATE public.fichas_tecnicas
       SET versao_atual = v_versao + 1, updated_at = now()
     WHERE id = v_ficha.id;
  END IF;

  RETURN jsonb_build_object(
    'ficha_id', v_ficha.id,
    'versao_registrada', v_versao,
    'nova_versao', CASE WHEN v_inseriu THEN v_versao + 1 ELSE v_versao END,
    'registrada', v_inseriu
  );
END;
$$;

-- =============================================
-- 9. Backfill idempotente (sem inventar histórico)
-- =============================================
INSERT INTO public.ficha_componentes (ficha_id, tipo_componente, insumo_id, quantidade, unidade, origem)
SELECT fi.ficha_id, 'insumo', fi.insumo_id, fi.quantidade, fi.unidade, 'backfill_ficha_itens'
  FROM public.ficha_itens fi
 WHERE NOT EXISTS (
   SELECT 1 FROM public.ficha_componentes fc
    WHERE fc.ficha_id = fi.ficha_id AND fc.insumo_id = fi.insumo_id
 );

-- Versão corrente das fichas existentes: snapshot apenas se ainda não houver.
INSERT INTO public.ficha_versoes (ficha_id, versao, snapshot, motivo)
SELECT f.id, f.versao_atual,
       jsonb_build_object(
         'ficha_id', f.id,
         'produto_id', f.produto_id,
         'rendimento', f.rendimento,
         'status_rendimento', f.status_rendimento,
         'perda_pct', f.perda_pct,
         'por_cento', f.por_cento,
         'origem_consumo', f.origem_consumo,
         'versao', f.versao_atual,
         'itens', COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'tipo', c.tipo_componente,
             'insumo_id', c.insumo_id,
             'receita_id', c.receita_id,
             'quantidade', c.quantidade,
             'unidade', c.unidade
           ) ORDER BY c.created_at, c.id)
           FROM public.ficha_componentes c WHERE c.ficha_id = f.id
         ), '[]'::jsonb)
       ),
       'snapshot inicial de backfill'
  FROM public.fichas_tecnicas f
 WHERE NOT EXISTS (
   SELECT 1 FROM public.ficha_versoes v
    WHERE v.ficha_id = f.id AND v.versao = f.versao_atual
 );

-- =============================================
-- 10. updated_at de receitas_base
-- =============================================
CREATE OR REPLACE FUNCTION public.tocar_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_receitas_base_updated ON public.receitas_base;
CREATE TRIGGER trg_receitas_base_updated
  BEFORE UPDATE ON public.receitas_base
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();

COMMIT;

-- ============================================================================
-- REVERSÃO (somente após autorização; nunca apagar histórico em uso)
-- 1. Parar de usar as funções/tabelas novas na aplicação.
-- 2. Exportar receitas_base, receita_componentes, ficha_componentes,
--    ficha_versoes e insumo_conversoes se houver dados reais.
-- 3. DROP TRIGGER trg_receitas_base_updated ON public.receitas_base;
-- 4. DROP FUNCTION public.registrar_versao_ficha(uuid, text);
-- 5. DROP FUNCTION public.ficha_necessidades(uuid, numeric);
-- 6. DROP FUNCTION public.receita_necessidades(uuid, numeric, integer, uuid[]);
-- 7. DROP FUNCTION public.receita_componentes_guard();
-- 8. DROP FUNCTION public.receita_gera_ciclo(uuid, uuid);
-- 9. DROP TABLE public.ficha_versoes, public.ficha_componentes,
--    public.receita_componentes, public.receitas_base, public.insumo_conversoes;
-- 10. As colunas status_rendimento/versao_atual/origem_consumo e
--     insumos.custo_informado podem permanecer (inertes) para evitar reescrita.
--     Só remover depois que nenhum código as ler.
-- NUNCA recriar ficha_itens a partir de ficha_componentes em produção sem
-- validação: ficha_itens continua sendo a fonte legada.
-- ============================================================================
