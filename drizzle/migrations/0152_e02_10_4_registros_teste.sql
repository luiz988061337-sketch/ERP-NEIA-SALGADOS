-- E02.10.4 - separacao auditavel dos registros de teste.
-- Migration aditiva para marcar pedidos de teste sem apagar historico e sem
-- alterar o significado de campos comerciais ou financeiros.
--
-- Decisao do proprietario (complemento de 05/12/2026): todos os pedidos
-- existentes sao de teste e nao representam vendas reais. Os indicadores
-- futuros devem excluir os pedidos marcados aqui.
--
-- Nao altera pedidos, itens, pagamentos, ledger, caixa, contas, estoque ou
-- reservas. Nao cria view aberta: a leitura direta da tabela e restrita e a
-- consulta pontual usa a funcao security definer pedido_e_registro_teste.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.pedidos') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.pedidos';
  END IF;
  IF to_regclass('public.admin_logs') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.admin_logs';
  END IF;
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: auth.users';
  END IF;
  IF to_regprocedure('public.has_role(uuid,app_role)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.has_role(uuid,app_role)';
  END IF;
  IF to_regclass('public.registros_teste') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'registros_teste'
       AND column_name = 'chave_idempotencia'
  ) THEN
    RAISE EXCEPTION 'registros_teste existente com formato divergente';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.registros_teste (
  pedido_id uuid PRIMARY KEY REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  evidencia text,
  responsavel uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  chave_idempotencia uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.registros_teste IS
  'E02.10.4: marca auditavel de pedido de teste. Nao apaga historico. Indicadores de vendas, financeiro e estoque devem excluir pedidos presentes nesta tabela.';

ALTER TABLE public.registros_teste ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.registros_teste
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.marcar_pedido_teste(
  p_pedido_id uuid,
  p_motivo text,
  p_evidencia text,
  p_chave_idempotencia uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existente public.registros_teste%ROWTYPE;
  v_outro record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'permissao_negada');
  END IF;
  IF NOT public.has_role(v_uid, 'admin') THEN
    RETURN jsonb_build_object('status', 'permissao_negada');
  END IF;
  IF p_pedido_id IS NULL
     OR p_chave_idempotencia IS NULL
     OR p_motivo IS NULL OR btrim(p_motivo) = '' THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;

  PERFORM 1 FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_invalido');
  END IF;

  SELECT * INTO v_existente
    FROM public.registros_teste
   WHERE pedido_id = p_pedido_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'ja_marcado',
      'pedido_id', p_pedido_id,
      'chave_idempotencia', v_existente.chave_idempotencia
    );
  END IF;

  SELECT pedido_id INTO v_outro
    FROM public.registros_teste
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF FOUND THEN
    RETURN jsonb_build_object('status', 'chave_idempotencia_conflitante');
  END IF;

  INSERT INTO public.registros_teste
    (pedido_id, motivo, evidencia, responsavel, chave_idempotencia)
  VALUES
    (p_pedido_id, btrim(p_motivo), NULLIF(btrim(coalesce(p_evidencia, '')), ''), v_uid, p_chave_idempotencia);

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (
    v_uid,
    'pedido_marcado_como_teste',
    jsonb_build_object(
      'pedido_id', p_pedido_id,
      'motivo', btrim(p_motivo),
      'chave_idempotencia', p_chave_idempotencia,
      'decisao', 'complemento E02.10.4 de 05/12/2026'
    )::text
  );

  RETURN jsonb_build_object('status', 'marcado', 'pedido_id', p_pedido_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.pedido_e_registro_teste(p_pedido_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.registros_teste WHERE pedido_id = p_pedido_id
  );
$$;

COMMENT ON FUNCTION public.pedido_e_registro_teste(uuid) IS
  'E02.10.4: informa se o pedido esta marcado como dado de teste. Uso obrigatorio nos indicadores reais para excluir pedidos de teste.';

REVOKE ALL ON FUNCTION public.marcar_pedido_teste(uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marcar_pedido_teste(uuid, text, text, uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.pedido_e_registro_teste(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pedido_e_registro_teste(uuid)
  TO authenticated, service_role;

COMMIT;
