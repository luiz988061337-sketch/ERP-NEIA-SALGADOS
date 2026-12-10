-- ============================================================================
-- 0161 — E02.12.4.2: correções de segurança e integração encontradas na revisão
-- das migrations 0156-0160.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- 1. A GUC `neia.manutencao` deixa de ser autorização independente: só libera
--    alteração de histórico quando a sessão também comprova papel privilegiado
--    (service_role ou admin). Qualquer usuário pode definir uma GUC customizada
--    (`SET neia.manutencao = 'on'`), portanto a GUC sozinha nunca autoriza.
-- 2. Prevenção de ciclos de receita passa a serializar a verificação
--    (advisory lock por transação), cobrindo duas inserções concorrentes
--    A->B e B->A.
-- 3. Consumo do pedido: UMA implementação, com a mesma autorização do contrato
--    publicado (0083/lote 06), expandindo sub-receitas via `ficha_necessidades`,
--    preservando a regra da 0150 (embalagem cadastrada não é baixada pela
--    ficha) e consolidando o mesmo insumo em UMA baixa FEFO por pedido.
--
-- Coexistência com o banco publicado (E02): o gatilho de produção chama o
-- worker privado `neia_operacao.consumir_insumos_pedido_interno(uuid)`, criado
-- fora do repositório (lote 06) e ajustado pela 0150. A 0161 não amplia a
-- autorização desse worker: ela o faz delegar à mesma implementação pública,
-- preservando o gatilho, a mensagem de erro e o ACL privado.
--
-- Não altera tabelas, dados, preços, RPCs financeiras 0144/0145 nem 0156-0160.
-- Depende de 0147 (`public.comercial_embalagens`) e de 0157
-- (`public.consumir_insumo_fefo`), já aplicadas na sequência da E02.
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Manutenção de histórico exige papel comprovado
-- =============================================
CREATE OR REPLACE FUNCTION public.manutencao_historico_autorizada()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_setting('neia.manutencao', true) = 'on', false)
     AND (
       COALESCE(auth.jwt() ->> 'role', '') = 'service_role'
       OR public.has_role(auth.uid(), 'admin')
     );
$$;

COMMENT ON FUNCTION public.manutencao_historico_autorizada() IS
  'E02.12.4.2: a GUC neia.manutencao só vale junto de sessão admin/service_role. GUC sozinha nunca autoriza.';

REVOKE ALL ON FUNCTION public.manutencao_historico_autorizada() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manutencao_historico_autorizada() TO authenticated;

CREATE OR REPLACE FUNCTION public.bloquear_alteracao_historico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.manutencao_historico_autorizada() THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'historico_imutavel: % em % exige manutencao autorizada',
    TG_OP, TG_TABLE_NAME;
END;
$$;

CREATE OR REPLACE FUNCTION public.insumo_lote_custo_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.custo_unitario IS NOT DISTINCT FROM OLD.custo_unitario THEN
    RETURN NEW;
  END IF;
  IF public.manutencao_historico_autorizada() THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.insumo_consumo_lote c WHERE c.lote_id = OLD.id) THEN
    RAISE EXCEPTION 'custo_historico_imutavel: lote % já consumido', OLD.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bloquear_alteracao_historico() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.insumo_lote_custo_guard() FROM PUBLIC, anon;

-- =============================================
-- 2. Ciclo de receita com verificação serializada
-- =============================================
CREATE OR REPLACE FUNCTION public.receita_componentes_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.componente_receita_id IS NOT NULL THEN
    -- Serializa a checagem: sem isso, A->B e B->A concorrentes passariam.
    PERFORM pg_advisory_xact_lock(hashtextextended('neia:receita_componentes', 0));
    IF NEW.componente_receita_id = NEW.receita_id
       OR public.receita_gera_ciclo(NEW.receita_id, NEW.componente_receita_id) THEN
      RAISE EXCEPTION 'receita_ciclo: a receita % não pode depender de si mesma',
        NEW.receita_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- =============================================
-- 3. Consumo do pedido: implementação única
-- =============================================
-- O banco publicado tem dois contratos de entrada para o mesmo corpo:
--   * public.consumir_insumos_pedido(uuid) — RPC pública (lote 06);
--   * neia_operacao.consumir_insumos_pedido_interno(uuid) — worker privado,
--     chamado por public.consumir_insumos_pedido_trigger() no início da
--     produção e reescrito pela 0150 (embalagem fora da ficha).
-- A 0161 cria a implementação única e faz os dois delegarem a ela: uma regra,
-- uma fórmula de custo, um único ponto de manutenção.
CREATE OR REPLACE FUNCTION public.consumir_insumos_pedido_impl(p_pedido_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_nec record;
  v_necessidades jsonb;
  v_status_invalido text;
  v_n integer := 0;
BEGIN
  -- Preserva o contrato de autorização do lote 06.
  IF ((current_setting('role', true) = 'none'
       AND pg_catalog.pg_has_role(session_user, 'postgres', 'USAGE'))
      OR (auth.uid() IS NOT NULL AND (
        public.has_role(auth.uid(), 'admin'::public.app_role)
        OR public.has_role(auth.uid(), 'financeiro'::public.app_role)
        OR public.has_role(auth.uid(), 'producao'::public.app_role)
      ))) IS NOT TRUE THEN
    RAISE EXCEPTION 'lote06_consumo_nao_autorizado' USING ERRCODE = '42501';
  END IF;
  IF p_pedido_id IS NULL THEN
    RAISE EXCEPTION 'pedido_invalido';
  END IF;

  -- Serializa consumos concorrentes do mesmo pedido (evita baixa dupla).
  PERFORM pg_advisory_xact_lock(hashtextextended(p_pedido_id::text, 0));

  IF EXISTS (SELECT 1 FROM public.insumo_movimentacoes
              WHERE tipo = 'consumo' AND referencia = p_pedido_id::text) THEN
    RETURN 'ja consumido';
  END IF;

  -- Captura uma única projeção física antes de validar e consolidar a baixa.
  SELECT COALESCE(jsonb_agg(to_jsonb(fn)), '[]'::jsonb)
    INTO v_necessidades
    FROM public.pedido_itens pi
    JOIN public.fichas_tecnicas ft ON ft.produto_id = pi.produto_id
    CROSS JOIN LATERAL public.ficha_necessidades(ft.id, pi.quantidade) fn
   WHERE pi.pedido_id = p_pedido_id
     AND ft.origem_consumo NOT IN ('por_fabricacao', 'nao_aplicavel');

  SELECT CASE
      WHEN n.status IS DISTINCT FROM 'ok' THEN COALESCE(n.status, 'status_ausente')
      WHEN n.insumo_id IS NULL THEN 'insumo_sem_identidade'
      ELSE 'quantidade_fisica_invalida'
    END INTO v_status_invalido
    FROM jsonb_to_recordset(v_necessidades)
      AS n(insumo_id uuid, quantidade_base numeric, status text)
   WHERE n.status IS DISTINCT FROM 'ok' OR n.insumo_id IS NULL
      OR n.quantidade_base IS NULL OR n.quantidade_base <= 0
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'ficha_incompleta: pedido % (%).', p_pedido_id, v_status_invalido;
  END IF;

  FOR v_nec IN
    SELECT n.insumo_id, sum(n.quantidade_base) AS quantidade_base
      FROM jsonb_to_recordset(v_necessidades)
        AS n(insumo_id uuid, quantidade_base numeric)
     WHERE NOT EXISTS (SELECT 1 FROM public.comercial_embalagens ce
                        WHERE ce.insumo_id = n.insumo_id)
     GROUP BY n.insumo_id
     ORDER BY n.insumo_id
  LOOP
    PERFORM public.consumir_insumo_fefo(
      v_nec.insumo_id, v_nec.quantidade_base, p_pedido_id::text, auth.uid(), NULL, NULL, 'consumo'
    );
    v_n := v_n + 1;
  END LOOP;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (auth.uid(), 'insumos_consumo',
          'pedido ' || p_pedido_id::text || ': ' || v_n::text || ' baixa(s) FEFO com custo');

  RETURN 'consumidos ' || v_n::text || ' itens de insumo';
END;
$$;

COMMENT ON FUNCTION public.consumir_insumos_pedido_impl(uuid) IS
  'E02.12.4.2: implementação única do consumo do pedido: expande sub-receitas, exclui embalagem cadastrada (0150) e consolida o insumo em uma baixa FEFO com custo histórico.';

-- Implementação interna: somente o dono (e as funções donas que a chamam).
REVOKE ALL ON FUNCTION public.consumir_insumos_pedido_impl(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Contrato público: mesma assinatura, mesma autorização, nova implementação.
CREATE OR REPLACE FUNCTION public.consumir_insumos_pedido(p_pedido_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN public.consumir_insumos_pedido_impl(p_pedido_id);
END;
$$;

COMMENT ON FUNCTION public.consumir_insumos_pedido(uuid) IS
  'E02.12.4.2: consumo do pedido com sub-receitas e custo histórico; autorização por papel (admin/financeiro/producao).';

REVOKE ALL ON FUNCTION public.consumir_insumos_pedido(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consumir_insumos_pedido(uuid) TO authenticated;

-- Contrato privado do banco publicado: o gatilho de produção chama o worker.
-- A 0161 não abre este caminho: o worker continua sem EXECUTE para os papéis
-- da aplicação e delega à mesma implementação (mesma guarda, mesma mensagem).
DO $worker$
DECLARE
  v_owner name;
BEGIN
  IF to_regprocedure('neia_operacao.consumir_insumos_pedido_interno(uuid)') IS NULL THEN
    RAISE NOTICE '0161: worker privado ausente (cluster limpo); nada a delegar.';
    RETURN;
  END IF;

  SELECT pg_get_userbyid(p.proowner) INTO v_owner
    FROM pg_proc p
   WHERE p.oid = to_regprocedure('neia_operacao.consumir_insumos_pedido_interno(uuid)');

  EXECUTE $sql$
    CREATE OR REPLACE FUNCTION neia_operacao.consumir_insumos_pedido_interno(p_pedido_id uuid)
    RETURNS text
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog, public
    AS $fn$
    BEGIN
      RETURN public.consumir_insumos_pedido_impl(p_pedido_id);
    END
    $fn$;
  $sql$;

  -- O worker continua privado para os papéis da aplicação.
  REVOKE ALL ON FUNCTION neia_operacao.consumir_insumos_pedido_interno(uuid)
    FROM PUBLIC, anon, authenticated, service_role;

  -- O dono do worker precisa poder chamar a implementação única.
  EXECUTE format(
    'GRANT EXECUTE ON FUNCTION public.consumir_insumos_pedido_impl(uuid) TO %I', v_owner);
END;
$worker$;

COMMIT;

-- ============================================================================
-- REVERSÃO
-- Preservar as guardas, ACLs e os registros históricos. Se necessário,
-- preparar uma correção incremental ensaiada contra o snapshot da janela.
-- ============================================================================
