-- E02.10.5 - reversao da 0153 (encerramento especifico do pedido de teste #1023).
-- Bloqueia se houver qualquer encerramento registrado: a trilha e auditavel e
-- nao deve ser apagada para "desfazer" o encerramento.
-- Uso: psql -v ON_ERROR_STOP=1 -f este-arquivo
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_total bigint;
BEGIN
  IF to_regclass('public.encerramentos_teste_reserva') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE 'SELECT count(*) FROM public.encerramentos_teste_reserva' INTO v_total;
  IF v_total > 0 THEN
    RAISE EXCEPTION 'reversao_bloqueada: % encerramento(s) registrado(s); preservar a trilha e reverter apenas a aplicacao', v_total;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.encerrar_pedido_teste_reserva_sem_proveniencia(uuid, text, text, uuid);
DROP TABLE IF EXISTS public.encerramentos_teste_reserva;
DROP TABLE IF EXISTS public.encerramentos_teste_autorizados;

COMMIT;

\echo E02105_REVERSAO_0153_OK
