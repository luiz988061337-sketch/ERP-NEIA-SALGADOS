-- ============================================================================
-- 0160 — E02.12.4.1: RLS, privilégios mínimos e imutabilidade dos históricos.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Princípios (seguem o padrão de 0075/0146):
--   * leitura operacional para admin/financeiro/producao;
--   * escrita direta apenas onde a UI legada já escrevia (fichas/receitas);
--     CMV, custo de lote e alocação de reserva só por RPC SECURITY DEFINER;
--   * nada de anon;
--   * histórico (ficha_versoes, cmv_eventos, lote_fabricado_custo,
--     lote_fabricado_origem, insumo_consumo_lote) não aceita UPDATE/DELETE.
--     Manutenção controlada exige `SET LOCAL neia.manutencao = 'on'`.
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Preflight
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.receitas_base') IS NULL
     OR to_regclass('public.ficha_componentes') IS NULL
     OR to_regclass('public.ficha_versoes') IS NULL
     OR to_regclass('public.insumo_conversoes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0156 antes da 0160';
  END IF;
  IF to_regclass('public.insumo_consumo_lote') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0157 antes da 0160';
  END IF;
  IF to_regclass('public.lote_fabricado_custo') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0158 antes da 0160';
  END IF;
  IF to_regclass('public.cmv_eventos') IS NULL
     OR to_regclass('public.reserva_lote_alocacao') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: aplique 0159 antes da 0160';
  END IF;
END $$;

-- =============================================
-- 2. Imutabilidade dos históricos
-- =============================================
CREATE OR REPLACE FUNCTION public.bloquear_alteracao_historico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('neia.manutencao', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'historico_imutavel: % em % exige manutencao autorizada',
    TG_OP, TG_TABLE_NAME;
END;
$$;

COMMENT ON FUNCTION public.bloquear_alteracao_historico() IS
  'E02.12.4.1: histórico não aceita UPDATE/DELETE. Correção é evento novo; manutenção exige SET LOCAL neia.manutencao = ''on''.';

DO $$
DECLARE
  v_tabela text;
BEGIN
  FOREACH v_tabela IN ARRAY ARRAY[
    'ficha_versoes',
    'insumo_consumo_lote',
    'lote_fabricado_custo',
    'lote_fabricado_origem',
    'cmv_eventos'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_imutavel ON public.%I', v_tabela, v_tabela);
    EXECUTE format(
      'CREATE TRIGGER trg_%s_imutavel BEFORE UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.bloquear_alteracao_historico()',
      v_tabela, v_tabela
    );
  END LOOP;
END $$;

-- Custo histórico do lote de insumo: não pode ser reescrito depois de consumido.
CREATE OR REPLACE FUNCTION public.insumo_lote_custo_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_setting('neia.manutencao', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF NEW.custo_unitario IS DISTINCT FROM OLD.custo_unitario
     AND EXISTS (SELECT 1 FROM public.insumo_consumo_lote c WHERE c.lote_id = OLD.id) THEN
    RAISE EXCEPTION 'custo_historico_imutavel: lote % já consumido', OLD.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_insumo_lote_custo_guard ON public.insumo_lotes;
CREATE TRIGGER trg_insumo_lote_custo_guard
  BEFORE UPDATE OF custo_unitario ON public.insumo_lotes
  FOR EACH ROW EXECUTE FUNCTION public.insumo_lote_custo_guard();

-- =============================================
-- 3. RLS
-- =============================================
ALTER TABLE public.receitas_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receita_componentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ficha_componentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ficha_versoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insumo_conversoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insumo_consumo_lote ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lote_fabricado_custo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lote_fabricado_origem ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserva_lote_alocacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cmv_eventos ENABLE ROW LEVEL SECURITY;

-- Receitas-base: leitura para produção; escrita só admin/financeiro.
DROP POLICY IF EXISTS "receitas_base read" ON public.receitas_base;
CREATE POLICY "receitas_base read" ON public.receitas_base FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao'));
DROP POLICY IF EXISTS "receitas_base write" ON public.receitas_base;
CREATE POLICY "receitas_base write" ON public.receitas_base FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));

DROP POLICY IF EXISTS "receita_componentes read" ON public.receita_componentes;
CREATE POLICY "receita_componentes read" ON public.receita_componentes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao'));
DROP POLICY IF EXISTS "receita_componentes write" ON public.receita_componentes;
CREATE POLICY "receita_componentes write" ON public.receita_componentes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));

-- Ficha: produção lê; alteração segue a regra já existente de fichas
-- (admin/financeiro escrevem, como em 0075).
DROP POLICY IF EXISTS "ficha_componentes read" ON public.ficha_componentes;
CREATE POLICY "ficha_componentes read" ON public.ficha_componentes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao'));
DROP POLICY IF EXISTS "ficha_componentes write" ON public.ficha_componentes;
CREATE POLICY "ficha_componentes write" ON public.ficha_componentes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));

-- Versões: somente leitura pela aplicação; escrita exclusiva da RPC.
DROP POLICY IF EXISTS "ficha_versoes read" ON public.ficha_versoes;
CREATE POLICY "ficha_versoes read" ON public.ficha_versoes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao') OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

DROP POLICY IF EXISTS "insumo_conversoes read" ON public.insumo_conversoes;
CREATE POLICY "insumo_conversoes read" ON public.insumo_conversoes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao'));
DROP POLICY IF EXISTS "insumo_conversoes write" ON public.insumo_conversoes;
CREATE POLICY "insumo_conversoes write" ON public.insumo_conversoes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));

-- Consumo por lote: leitura para auditoria; escrita só pela RPC FEFO.
DROP POLICY IF EXISTS "insumo_consumo_lote read" ON public.insumo_consumo_lote;
CREATE POLICY "insumo_consumo_lote read" ON public.insumo_consumo_lote FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao') OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

-- Custo do lote fabricado: leitura operacional/contábil; sem escrita direta.
DROP POLICY IF EXISTS "lote_fabricado_custo read" ON public.lote_fabricado_custo;
CREATE POLICY "lote_fabricado_custo read" ON public.lote_fabricado_custo FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao') OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

DROP POLICY IF EXISTS "lote_fabricado_origem read" ON public.lote_fabricado_origem;
CREATE POLICY "lote_fabricado_origem read" ON public.lote_fabricado_origem FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao') OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

-- Alocação reserva->lote: leitura operacional; escrita só pela RPC.
DROP POLICY IF EXISTS "reserva_lote_alocacao read" ON public.reserva_lote_alocacao;
CREATE POLICY "reserva_lote_alocacao read" ON public.reserva_lote_alocacao FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR public.has_role(auth.uid(),'producao') OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

-- CMV: leitura restrita ao financeiro/contábil; escrita só por RPC.
DROP POLICY IF EXISTS "cmv_eventos read" ON public.cmv_eventos;
CREATE POLICY "cmv_eventos read" ON public.cmv_eventos FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro')
      OR COALESCE(public.has_role(auth.uid(), (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false));

-- =============================================
-- 4. Privilégios
-- =============================================
REVOKE ALL ON public.receitas_base, public.receita_componentes,
  public.ficha_componentes, public.ficha_versoes, public.insumo_conversoes,
  public.insumo_consumo_lote, public.lote_fabricado_custo,
  public.lote_fabricado_origem, public.reserva_lote_alocacao,
  public.cmv_eventos
  FROM PUBLIC, anon;

GRANT SELECT ON public.receitas_base, public.receita_componentes,
  public.ficha_componentes, public.ficha_versoes, public.insumo_conversoes,
  public.insumo_consumo_lote, public.lote_fabricado_custo,
  public.lote_fabricado_origem, public.reserva_lote_alocacao,
  public.cmv_eventos
  TO authenticated;

-- Escrita direta apenas onde a UI legada opera: receitas e ficha.
GRANT INSERT, UPDATE, DELETE ON public.receitas_base, public.receita_componentes,
  public.ficha_componentes, public.insumo_conversoes
  TO authenticated;

-- =============================================
-- 5. Funções: nunca anon; authenticated conforme o papel verificado dentro
-- =============================================
REVOKE ALL ON FUNCTION public.registrar_versao_ficha(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_versao_ficha(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.receita_necessidades(uuid, numeric, integer, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receita_necessidades(uuid, numeric, integer, uuid[]) TO authenticated;

REVOKE ALL ON FUNCTION public.ficha_necessidades(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ficha_necessidades(uuid, numeric) TO authenticated;

REVOKE ALL ON FUNCTION public.receita_gera_ciclo(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receita_gera_ciclo(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.consumir_insumo_fefo(uuid, numeric, text, uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consumir_insumo_fefo(uuid, numeric, text, uuid, uuid, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.receber_compra_item_detalhado(
  uuid, numeric, text, date, uuid, numeric, numeric, numeric, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.receber_compra_item_detalhado(
  uuid, numeric, text, date, uuid, numeric, numeric, numeric, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_fabricacao_multipla_custo(
  jsonb, date, date, text, uuid, text, text, numeric, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_fabricacao_multipla_custo(
  jsonb, date, date, text, uuid, text, text, numeric, boolean, text) TO authenticated;

REVOKE ALL ON FUNCTION public.alocar_reserva_lote(uuid, uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alocar_reserva_lote(uuid, uuid, integer, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.registrar_evento_cmv(
  uuid, text, text, numeric, numeric, jsonb, text, uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_evento_cmv(
  uuid, text, text, numeric, numeric, jsonb, text, uuid, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.reconhecer_cmv_pedido(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconhecer_cmv_pedido(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancelar_cmv_pedido(uuid, text, text, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancelar_cmv_pedido(uuid, text, text, boolean, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.cmv_apurado_periodo(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cmv_apurado_periodo(date, date) TO authenticated;

COMMIT;

-- ============================================================================
-- REVERSÃO
-- 1. DROP TRIGGER trg_<tabela>_imutavel nas cinco tabelas de histórico.
-- 2. DROP FUNCTION public.insumo_lote_custo_guard(); e o trigger.
-- 3. DROP FUNCTION public.bloquear_alteracao_historico();
-- 4. DROP POLICY ... em cada tabela nova.
-- 5. MANTER os dados; reverter acesso não apaga histórico.
-- ============================================================================
