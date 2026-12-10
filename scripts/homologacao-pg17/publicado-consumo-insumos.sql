-- E02.12.4.2 — emulação LOCAL do estado publicado do consumo de insumos.
--
-- O banco de homologação (pós E02) não é reproduzível a partir do repositório:
-- o worker privado `neia_operacao.consumir_insumos_pedido_interno(uuid)` foi
-- criado fora do repositório (lote 06 — scripts/homologacao-pg17/lfl-finalizacao-0123/
-- lote06-autorizacao-rpcs/06-autorizacao-rpcs.sql) e a 0150 o reescreve.
--
-- Este arquivo reconstrói, no cluster descartável do ensaio, exatamente esse
-- estado: o corpo público vira worker privado (cópia literal do corpo já
-- instalado, como fez o lote 06), a RPC pública vira o delegador com guarda por
-- papel e o adaptador do gatilho passa a chamar o worker. É o que permite
-- replayar a 0150 e provar a coexistência da 0161 com o contrato publicado.
--
-- NADA é executado remotamente. Nenhum dado de negócio é criado aqui.
-- O harness aplica este arquivo em transação única (--single-transaction).

CREATE SCHEMA IF NOT EXISTS neia_operacao;

-- 1. Worker privado: cópia literal do corpo público instalado (lote 06).
DO $consumo$
DECLARE v_oid oid; v_def text; v_owner name; v_body text;
BEGIN
  v_oid := to_regprocedure('public.consumir_insumos_pedido(uuid)');
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'consumo ausente: public.consumir_insumos_pedido(uuid)';
  END IF;
  SELECT pg_get_functiondef(p.oid), pg_get_userbyid(p.proowner), p.prosrc
    INTO v_def, v_owner, v_body
    FROM pg_proc p WHERE p.oid = v_oid;
  IF v_body LIKE '%lote06:%' THEN
    RAISE EXCEPTION 'Consumo parcialmente adaptado';
  END IF;
  v_def := replace(v_def, 'FUNCTION public.consumir_insumos_pedido(',
    'FUNCTION neia_operacao.consumir_insumos_pedido_interno(');
  EXECUTE v_def;
  EXECUTE format('ALTER FUNCTION neia_operacao.consumir_insumos_pedido_interno(uuid) OWNER TO %I', v_owner);
  REVOKE ALL ON FUNCTION neia_operacao.consumir_insumos_pedido_interno(uuid)
    FROM PUBLIC, anon, authenticated, service_role;
END;
$consumo$;

-- 2. RPC pública com autorização por papel (lote 06).
CREATE OR REPLACE FUNCTION public.consumir_insumos_pedido(p_pedido_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $function$
BEGIN
  -- lote06: consumo publico com autorizacao por papel
  IF ((current_setting('role',true)='none' AND pg_catalog.pg_has_role(session_user,'postgres','USAGE'))
      OR (auth.uid() IS NOT NULL AND (
      public.has_role(auth.uid(),'admin'::public.app_role)
      OR public.has_role(auth.uid(),'financeiro'::public.app_role)
      OR public.has_role(auth.uid(),'producao'::public.app_role)))) IS NOT TRUE THEN
    RAISE EXCEPTION 'lote06_consumo_nao_autorizado' USING ERRCODE='42501';
  END IF;
  RETURN neia_operacao.consumir_insumos_pedido_interno(p_pedido_id);
END $function$;

-- 3. Adaptador do gatilho: preserva NEW.id, retorno NEW e o gatilho existente.
CREATE OR REPLACE FUNCTION public.consumir_insumos_pedido_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $function$
BEGIN
  PERFORM neia_operacao.consumir_insumos_pedido_interno(NEW.id);
  RETURN NEW;
END $function$;

-- 4. ACL público: execução apenas para sessão autenticada (estado publicado).
REVOKE ALL ON FUNCTION public.consumir_insumos_pedido(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consumir_insumos_pedido(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.consumir_insumos_pedido_trigger() FROM PUBLIC, anon, authenticated, service_role;
