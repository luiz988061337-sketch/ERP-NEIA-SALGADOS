-- E02.10.4 - 0129 definitiva e restrita aos vínculos operacionais.
-- PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Substitui a ponte experimental da E02.10.3. O escopo é somente a identidade
-- canônica sabor_chave -> produto_id exigida pela 0146:
--   * tabela sabores_estoque_vinculos, vazia na instalação;
--   * RPC administrativa vincular_sabor_estoque_produto;
--   * leitura de equipe e escrita somente pela RPC (admin).
--
-- Não altera pedidos, itens, pagamentos, ledger, reservas, lotes, estoque,
-- 0143, 0144 ou 0145. Não cria vínculo automático e não libera estoque.
-- É idempotente: reexecutar sobre a mesma instalação não duplica objetos nem
-- amplia permissões. A reversão segura está em
-- scripts/homologacao-pg17/reverter-0129-vinculos-e02-10-4.sql.

BEGIN;

-- =============================================
-- 1. Preflight
-- =============================================
DO $$
DECLARE
  v_cols integer;
BEGIN
  IF to_regclass('public.sabores_estoque') IS NULL
     OR to_regclass('public.produtos') IS NULL
     OR to_regclass('public.admin_logs') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: 0129 exige sabores_estoque, produtos e admin_logs';
  END IF;
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: schema auth.users';
  END IF;
  IF to_regprocedure('public.has_role(uuid,public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.has_role';
  END IF;
  IF to_regprocedure('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: criar_pedido_com_reserva';
  END IF;
  -- Preserva o grantor/dono histórico da RPC de pedidos. Em homologação e
  -- produção o executor é o mesmo papel que criou a função.
  IF current_user <> (
    SELECT pg_get_userbyid(proowner)
      FROM pg_proc
     WHERE oid = 'public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure
  ) THEN
    RAISE EXCEPTION 'executor_deve_ser_proprietario_da_rpc_de_pedidos';
  END IF;

  IF to_regclass('public.sabores_estoque_vinculos') IS NOT NULL THEN
    SELECT count(*) INTO v_cols
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'sabores_estoque_vinculos'
       AND column_name IN ('chave','produto_id','tipo','fator_unidades','ativo',
                           'conferido_por','conferido_em','observacao');
    IF v_cols <> 8 THEN
      RAISE EXCEPTION 'sabores_estoque_vinculos existente com formato divergente; reconciliar antes de reaplicar';
    END IF;
  END IF;
END;
$$;

-- =============================================
-- 2. Tabela de vínculos (vazia por decisão do proprietário)
-- =============================================
CREATE TABLE IF NOT EXISTS public.sabores_estoque_vinculos (
  chave text NOT NULL REFERENCES public.sabores_estoque(chave) ON DELETE RESTRICT,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo = 'unitario'),
  fator_unidades integer NOT NULL CHECK (fator_unidades = 1),
  ativo boolean NOT NULL DEFAULT true,
  conferido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  conferido_em timestamptz NOT NULL DEFAULT now(),
  observacao text,
  PRIMARY KEY (chave, produto_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS sabores_vinculos_produto_ativo_idx
  ON public.sabores_estoque_vinculos (produto_id) WHERE ativo;
CREATE UNIQUE INDEX IF NOT EXISTS sabores_vinculos_chave_ativo_idx
  ON public.sabores_estoque_vinculos (chave) WHERE ativo;

COMMENT ON TABLE public.sabores_estoque_vinculos IS
  'Vínculo explícito e conferido entre sabor canônico e produto comercial. Não é criado automaticamente e não movimenta estoque.';

ALTER TABLE public.sabores_estoque_vinculos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sabores_estoque_vinculos
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.sabores_estoque_vinculos TO authenticated;

DROP POLICY IF EXISTS sabores_vinculos_leitura_equipe ON public.sabores_estoque_vinculos;
CREATE POLICY sabores_vinculos_leitura_equipe ON public.sabores_estoque_vinculos
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'producao')
    OR public.has_role(auth.uid(), 'atendente')
  );

-- =============================================
-- 3. RPC administrativa (uma unidade por sabor/produto)
-- =============================================
CREATE OR REPLACE FUNCTION public.vincular_sabor_estoque_produto(
  p_chave text,
  p_produto_id uuid,
  p_fator_unidades integer DEFAULT 1,
  p_tipo text DEFAULT 'unitario',
  p_observacao text DEFAULT NULL,
  p_substituir boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_ator uuid := auth.uid();
  v_produto_atual uuid;
  v_ja_vinculado boolean;
BEGIN
  IF v_ator IS NULL OR NOT public.has_role(v_ator, 'admin') THEN
    RETURN jsonb_build_object('status', 'permissao_negada');
  END IF;
  IF p_chave IS NULL OR p_produto_id IS NULL OR p_fator_unidades IS DISTINCT FROM 1
     OR p_tipo IS DISTINCT FROM 'unitario' OR p_substituir IS DISTINCT FROM false THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('salgados:vinculo:produto:' || p_produto_id, 0));
  SELECT produto_id INTO v_produto_atual
    FROM public.sabores_estoque WHERE chave = p_chave FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'sabor_inexistente');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.produtos WHERE id = p_produto_id) THEN
    RETURN jsonb_build_object('status', 'produto_inexistente');
  END IF;
  IF (v_produto_atual IS NOT NULL AND v_produto_atual <> p_produto_id)
     OR EXISTS (SELECT 1 FROM public.sabores_estoque WHERE produto_id = p_produto_id AND chave <> p_chave)
     OR EXISTS (SELECT 1 FROM public.sabores_estoque_vinculos WHERE chave = p_chave AND ativo AND produto_id <> p_produto_id) THEN
    RETURN jsonb_build_object('status', 'conflito');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.sabores_estoque_vinculos WHERE chave = p_chave AND produto_id = p_produto_id AND ativo
  ) INTO v_ja_vinculado;
  IF v_ja_vinculado AND v_produto_atual = p_produto_id THEN
    RETURN jsonb_build_object('status', 'ja_registrado', 'chave', p_chave, 'produto_id', p_produto_id);
  END IF;

  BEGIN
    INSERT INTO public.sabores_estoque_vinculos
      (chave, produto_id, tipo, fator_unidades, ativo, conferido_por, conferido_em, observacao)
    VALUES (p_chave, p_produto_id, 'unitario', 1, true, v_ator, now(), left(coalesce(p_observacao, ''), 500))
    ON CONFLICT (chave, produto_id) DO UPDATE SET
      ativo = true, conferido_por = excluded.conferido_por,
      conferido_em = excluded.conferido_em, observacao = excluded.observacao;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('status', 'conflito');
  END;

  UPDATE public.sabores_estoque SET produto_id = p_produto_id WHERE chave = p_chave;
  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (v_ator, 'sabor_estoque_vinculo_gravado', jsonb_build_object('chave', p_chave, 'produto_id', p_produto_id)::text);
  RETURN jsonb_build_object('status', 'ok', 'chave', p_chave, 'produto_id', p_produto_id);
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_sabor_estoque_produto(text, uuid, integer, text, text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vincular_sabor_estoque_produto(text, uuid, integer, text, text, boolean)
  TO authenticated;

COMMIT;
