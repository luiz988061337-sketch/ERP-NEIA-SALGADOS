-- E02.10.4 - reversao da 0152 (registros de teste).
-- Bloqueia se houver qualquer pedido marcado: a marcacao e trilha auditavel e
-- nao deve ser apagada para "desfazer" a separacao dos dados de teste.
-- Uso: psql -v ON_ERROR_STOP=1 -f este-arquivo
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_total bigint;
BEGIN
  IF to_regclass('public.registros_teste') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'SELECT count(*) FROM public.registros_teste' INTO v_total;
  IF v_total > 0 THEN
    RAISE EXCEPTION 'reversao_bloqueada: % pedido(s) marcado(s) como teste; preservar a trilha e reverter apenas a aplicacao', v_total;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.pedido_e_registro_teste(uuid);
DROP FUNCTION IF EXISTS public.marcar_pedido_teste(uuid, text, text, uuid);
DROP TABLE IF EXISTS public.registros_teste;

COMMIT;

\echo E02104_REVERSAO_0152_OK
