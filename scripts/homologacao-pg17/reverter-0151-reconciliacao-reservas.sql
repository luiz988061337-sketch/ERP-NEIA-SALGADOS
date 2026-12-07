-- E02.10.4 - reversão segura da 0151.
-- Executar somente após autorização e com a trilha vazia.
-- Com qualquer reconciliação registrada, preservar a trilha e avaliar
-- compensação; não apagar histórico.
\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.reconciliacao_reservas_historicas') IS NULL THEN
    RAISE NOTICE '0151 já ausente; nada a reverter';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.reconciliacao_reservas_historicas) THEN
    RAISE EXCEPTION 'reversao_bloqueada: existe trilha de reconciliacao; preservar e avaliar compensacao';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.reconciliar_reserva_historica(uuid, text, uuid, text);
DROP TABLE IF EXISTS public.reconciliacao_reservas_historicas;
DROP TABLE IF EXISTS public.reconciliacao_reservas_autorizadas;

COMMIT;
\echo REVERSAO_0151_RECONCILIACAO_OK
