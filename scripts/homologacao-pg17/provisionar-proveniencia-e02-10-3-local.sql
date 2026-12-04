\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  v_dir text := replace(current_setting('data_directory'), chr(92), '/');
BEGIN
  IF (
    (inet_server_addr() IS NULL AND current_database() = 'postgres'
      AND v_dir = '/tmp/neia-e02103/data'
      AND current_setting('cron.launch_active_jobs', true) = 'off')
    OR (inet_server_addr() = inet '127.0.0.1'
      AND (current_database() = 'neia_recovery' OR current_database() ~ '^neia_prova_e02103_[a-f0-9]{8}$')
      AND v_dir ~ '^C:/workspace/neia-recovery-[a-f0-9]{32}/data$')
  ) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'restauracao_local_nao_verificada';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reserva_proveniencia_config WHERE id AND controlado) THEN
    RAISE EXCEPTION 'regime_ja_ativo';
  END IF;
END;
$$;

INSERT INTO public.reserva_proveniencia_config (id, controlado)
VALUES (true, false)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF (SELECT count(*) FROM public.reserva_proveniencia_config WHERE id AND NOT controlado) <> 1 THEN
    RAISE EXCEPTION 'configuracao_de_proveniencia_divergente';
  END IF;
END;
$$;

COMMIT;
