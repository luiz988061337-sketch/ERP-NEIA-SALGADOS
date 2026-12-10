BEGIN;

CREATE FUNCTION public.editar_ficha_versionada(
  p_ficha_id uuid, p_versao integer, p_acao text, p_dados jsonb, p_motivo text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  v_versao integer;
  v_id uuid;
BEGIN
  SELECT versao_atual INTO v_versao FROM public.fichas_tecnicas
   WHERE id = p_ficha_id FOR UPDATE;
  IF NOT FOUND OR v_versao IS DISTINCT FROM p_versao THEN
    RAISE EXCEPTION 'ficha_versao_divergente' USING ERRCODE = '40001';
  END IF;
  IF (public.registrar_versao_ficha(p_ficha_id, p_motivo)->>'registrada')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'ficha_versao_nao_registrada' USING ERRCODE = '40001';
  END IF;

  CASE p_acao
    WHEN 'parametros' THEN
      UPDATE public.fichas_tecnicas SET
        rendimento = (p_dados->>'rendimento')::numeric,
        perda_pct = (p_dados->>'perda_pct')::numeric,
        por_cento = (p_dados->>'por_cento')::boolean,
        obs = p_dados->>'obs',
        status_rendimento = p_dados->>'status_rendimento',
        origem_consumo = p_dados->>'origem_consumo',
        updated_at = now()
      WHERE id = p_ficha_id RETURNING id INTO v_id;
    WHEN 'adicionar_insumo' THEN
      INSERT INTO public.ficha_itens(ficha_id, insumo_id, quantidade, unidade)
      VALUES (p_ficha_id, (p_dados->>'insumo_id')::uuid,
        (p_dados->>'quantidade')::numeric, p_dados->>'unidade')
      RETURNING id INTO v_id;
    WHEN 'remover_insumo' THEN
      DELETE FROM public.ficha_itens WHERE ficha_id = p_ficha_id
        AND id = (p_dados->>'id')::uuid RETURNING id INTO v_id;
    WHEN 'vincular_receita' THEN
      INSERT INTO public.ficha_componentes(ficha_id, tipo_componente, receita_id, quantidade, unidade, origem)
      VALUES (p_ficha_id, 'receita', (p_dados->>'receita_id')::uuid,
        (p_dados->>'quantidade')::numeric, p_dados->>'unidade', 'manual')
      RETURNING id INTO v_id;
    WHEN 'remover_componente' THEN
      DELETE FROM public.ficha_componentes WHERE ficha_id = p_ficha_id
        AND id = (p_dados->>'id')::uuid AND origem = 'manual' RETURNING id INTO v_id;
    ELSE RAISE EXCEPTION 'acao_ficha_invalida';
  END CASE;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'ficha_alteracao_nao_confirmada';
  END IF;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.aplicar_preco_com_historico(
  p_produto_id uuid, p_preco_anterior numeric, p_preco_novo numeric, p_motivo text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  v_id uuid;
BEGIN
  IF (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'financeiro')) IS NOT TRUE THEN
    RAISE EXCEPTION 'preco_alteracao_nao_autorizada' USING ERRCODE = '42501';
  END IF;
  IF to_regclass('public.preco_historico') IS NULL THEN
    RAISE EXCEPTION 'preco_historico_indisponivel' USING ERRCODE = '55000';
  END IF;
  IF p_preco_novo IS NULL OR p_preco_novo <= 0 OR p_preco_novo IS NOT DISTINCT FROM p_preco_anterior THEN
    RAISE EXCEPTION 'preco_novo_invalido';
  END IF;
  UPDATE public.produtos SET preco = p_preco_novo
   WHERE id = p_produto_id AND preco = p_preco_anterior
   RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'preco_alteracao_nao_confirmada' USING ERRCODE = '40001';
  END IF;
  INSERT INTO public.preco_historico(produto_id, preco_antigo, preco_novo, motivo, usuario)
  VALUES (v_id, p_preco_anterior, p_preco_novo, p_motivo, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.editar_ficha_versionada(uuid, integer, text, jsonb, text),
  public.aplicar_preco_com_historico(uuid, numeric, numeric, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.editar_ficha_versionada(uuid, integer, text, jsonb, text),
  public.aplicar_preco_com_historico(uuid, numeric, numeric, text) TO authenticated;

ALTER TABLE public.receitas_base ADD COLUMN versao_atual integer NOT NULL DEFAULT 1;

CREATE TABLE public.receita_versoes (
  receita_id uuid NOT NULL REFERENCES public.receitas_base(id) ON DELETE RESTRICT,
  versao integer NOT NULL,
  snapshot jsonb NOT NULL,
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (receita_id, versao)
);
ALTER TABLE public.receita_versoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receita_versoes FROM PUBLIC, anon, authenticated;
CREATE TRIGGER receita_versoes_historico_guard BEFORE UPDATE OR DELETE ON public.receita_versoes
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_alteracao_historico();

CREATE FUNCTION public.editar_componente_receita_versionada(
  p_receita_id uuid, p_versao integer, p_acao text, p_dados jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_receita public.receitas_base;
  v_id uuid;
BEGIN
  IF v_uid IS NULL OR (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'financeiro')) IS NOT TRUE THEN
    RAISE EXCEPTION 'receita_alteracao_nao_autorizada' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_receita FROM public.receitas_base WHERE id = p_receita_id FOR UPDATE;
  IF NOT FOUND OR v_receita.versao_atual IS DISTINCT FROM p_versao THEN
    RAISE EXCEPTION 'receita_versao_divergente' USING ERRCODE = '40001';
  END IF;
  INSERT INTO public.receita_versoes(receita_id, versao, snapshot, criado_por)
  SELECT p_receita_id, p_versao, jsonb_build_object('receita', to_jsonb(v_receita),
    'componentes', COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.id), '[]'::jsonb)), v_uid
  FROM public.receita_componentes c WHERE c.receita_id = p_receita_id;

  CASE p_acao
    WHEN 'adicionar' THEN
      INSERT INTO public.receita_componentes(receita_id, tipo_componente, insumo_id,
        componente_receita_id, quantidade, unidade)
      VALUES (p_receita_id, p_dados->>'tipo_componente', (p_dados->>'insumo_id')::uuid,
        (p_dados->>'componente_receita_id')::uuid, (p_dados->>'quantidade')::numeric,
        p_dados->>'unidade')
      RETURNING id INTO v_id;
    WHEN 'remover' THEN
      DELETE FROM public.receita_componentes WHERE receita_id = p_receita_id
        AND id = (p_dados->>'id')::uuid RETURNING id INTO v_id;
    ELSE RAISE EXCEPTION 'acao_receita_invalida';
  END CASE;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'receita_alteracao_nao_confirmada';
  END IF;
  UPDATE public.receitas_base SET versao_atual = p_versao + 1 WHERE id = p_receita_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.editar_componente_receita_versionada(uuid, integer, text, jsonb)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.editar_componente_receita_versionada(uuid, integer, text, jsonb)
  TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.receita_componentes FROM authenticated;

COMMIT;
