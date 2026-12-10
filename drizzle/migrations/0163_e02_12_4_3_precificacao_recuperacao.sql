-- E02.12.4.3: regulariza a fundação da 0076 e registra recibos de operações.
BEGIN;
ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS tempo_mao_obra_min numeric(8,2) NOT NULL DEFAULT 0.5
  CHECK (tempo_mao_obra_min >= 0);

COMMENT ON COLUMN public.produtos.tempo_mao_obra_min IS
  'Minutos de mão de obra por unidade (custo = tempo × R$/h ÷ rendimento).';

CREATE TABLE IF NOT EXISTS public.precificacao_config (
  id boolean PRIMARY KEY DEFAULT true,
  margem_desejada_pct numeric(5,2) NOT NULL DEFAULT 40 CHECK (margem_desejada_pct >= 0 AND margem_desejada_pct < 100),
  margem_baixa_pct numeric(5,2) NOT NULL DEFAULT 15 CHECK (margem_baixa_pct >= 0 AND margem_baixa_pct < 100),
  mao_obra_hora numeric(10,2) NOT NULL DEFAULT 25 CHECK (mao_obra_hora >= 0),
  gas_hora numeric(10,2) NOT NULL DEFAULT 8 CHECK (gas_hora >= 0),
  custos_fixos_mensais numeric(12,2) NOT NULL DEFAULT 6000 CHECK (custos_fixos_mensais >= 0),
  volume_mensal_estimado integer NOT NULL DEFAULT 10000 CHECK (volume_mensal_estimado > 0),
  taxa_credito_pct numeric(5,2) NOT NULL DEFAULT 5 CHECK (taxa_credito_pct >= 0 AND taxa_credito_pct < 100),
  taxa_debito_pct numeric(5,2) NOT NULL DEFAULT 2 CHECK (taxa_debito_pct >= 0 AND taxa_debito_pct < 100),
  taxa_pix_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (taxa_pix_pct >= 0 AND taxa_pix_pct < 100),
  taxa_ifood_pct numeric(5,2) NOT NULL DEFAULT 27 CHECK (taxa_ifood_pct >= 0 AND taxa_ifood_pct < 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT precificacao_config_uma_linha CHECK (id = true)
);

INSERT INTO public.precificacao_config (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.preco_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  preco_antigo numeric(10,2) NOT NULL,
  preco_novo numeric(10,2) NOT NULL,
  usuario uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  motivo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS preco_hist_produto_idx ON public.preco_historico (produto_id);
ALTER TABLE public.precificacao_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preco_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY precificacao_config_leitura_e021243 ON public.precificacao_config
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));
CREATE POLICY precificacao_config_edicao_e021243 ON public.precificacao_config
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));

CREATE POLICY preco_historico_leitura_e021243 ON public.preco_historico
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY preco_historico_inclusao_e021243 ON public.preco_historico
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin') AND usuario = auth.uid());
REVOKE ALL ON public.precificacao_config, public.preco_historico FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE ON public.precificacao_config TO authenticated;
GRANT SELECT, INSERT ON public.preco_historico TO authenticated;

-- A tabela privada guarda a resposta exata, na mesma transação da operação.
CREATE TABLE neia_operacao.recibos_estoque (
  chave uuid PRIMARY KEY,
  ator uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('recebimento','perda','fabricacao')),
  dados_sha256 bytea NOT NULL,
  resposta jsonb NOT NULL
);
ALTER TABLE neia_operacao.recibos_estoque ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON neia_operacao.recibos_estoque FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.operacao_estoque_recuperavel(p_tipo text, p_chave uuid, p_dados jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hash bytea;
  v_recibo neia_operacao.recibos_estoque;
  v_resultado jsonb;
BEGIN
  IF v_uid IS NULL OR (
    public.has_role(v_uid, 'admin')
    OR (p_tipo IN ('recebimento', 'perda') AND public.has_role(v_uid, 'financeiro'))
    OR (p_tipo IN ('perda', 'fabricacao') AND public.has_role(v_uid, 'producao'))
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'operacao_estoque_nao_autorizada' USING ERRCODE = '42501';
  END IF;
  IF p_chave IS NULL OR p_tipo IS NULL OR p_tipo NOT IN ('recebimento','perda','fabricacao')
     OR (p_dados IS NOT NULL AND jsonb_typeof(p_dados) <> 'object') THEN
    RAISE EXCEPTION 'identidade_operacao_invalida' USING ERRCODE = '22023';
  END IF;

  IF p_dados IS NOT NULL THEN
    v_hash := sha256(convert_to(p_dados::text,'UTF8'));
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('neia:recibo:' || p_chave::text, 0));
  SELECT * INTO v_recibo FROM neia_operacao.recibos_estoque WHERE chave = p_chave;
  IF FOUND THEN
    IF v_recibo.ator IS DISTINCT FROM v_uid OR v_recibo.tipo IS DISTINCT FROM p_tipo THEN
      RAISE EXCEPTION 'operacao_estoque_nao_autorizada' USING ERRCODE = '42501';
    END IF;
    IF p_dados IS NOT NULL AND v_recibo.dados_sha256 IS DISTINCT FROM v_hash THEN
      RAISE EXCEPTION 'chave_operacao_conteudo_divergente' USING ERRCODE = '22023';
    END IF;
    RETURN v_recibo.resposta;
  END IF;
  IF p_dados IS NULL THEN
    RETURN NULL;
  END IF;

  CASE p_tipo
    WHEN 'recebimento' THEN
      v_resultado := public.receber_compra_item_detalhado(
        (p_dados->>'p_item_id')::uuid, (p_dados->>'p_qtd')::numeric, p_dados->>'p_unidade',
        (p_dados->>'p_validade')::date, p_chave, (p_dados->>'p_fator_conversao')::numeric,
        (p_dados->>'p_desconto')::numeric, (p_dados->>'p_despesas')::numeric,
        p_dados->>'p_documento', (p_dados->>'p_custo_confirmado')::boolean);
      IF (v_resultado->>'status') IS DISTINCT FROM 'recebido' THEN
        RAISE EXCEPTION 'recebimento_sem_novo_recibo';
      END IF;
    WHEN 'perda' THEN
      v_resultado := public.consumir_insumo_fefo(
        (p_dados->>'p_insumo_id')::uuid, (p_dados->>'p_quantidade')::numeric,
        p_dados->>'p_referencia', v_uid, p_chave, NULL, 'perda');
      IF COALESCE(v_resultado->>'status','') NOT IN ('consumido','consumido_parcial') THEN
        RAISE EXCEPTION 'perda_sem_novo_recibo';
      END IF;
    WHEN 'fabricacao' THEN
      v_resultado := public.registrar_fabricacao_multipla_custo(
        p_dados->'p_lancamento', (p_dados->>'p_fabricacao')::date, (p_dados->>'p_validade')::date,
        p_dados->>'p_codigo_base', p_chave, p_dados->>'p_fingerprint', p_dados->>'p_observacao',
        (p_dados->>'p_custo_operacional')::numeric, (p_dados->>'p_custo_operacional_confirmado')::boolean,
        p_dados->>'p_criterio_rateio');
      IF (v_resultado->>'status') IS DISTINCT FROM 'registrado' THEN
        RAISE EXCEPTION 'fabricacao_sem_novo_recibo';
      END IF;
  END CASE;
  INSERT INTO neia_operacao.recibos_estoque(chave, ator, tipo, dados_sha256, resposta)
  VALUES (p_chave, v_uid, p_tipo, v_hash, v_resultado);
  RETURN v_resultado;
END;
$$;
REVOKE ALL ON FUNCTION public.operacao_estoque_recuperavel(text,uuid,jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.operacao_estoque_recuperavel(text,uuid,jsonb) TO authenticated;
COMMIT;
