-- Baixa explícita das embalagens. O saldo e os lotes continuam no estoque de insumos.
BEGIN;

CREATE TABLE public.embalagem_uso_pedido (
  id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id),
  funcionario_id uuid NOT NULL,
  consumidas jsonb NOT NULL CHECK (jsonb_typeof(consumidas) = 'object'),
  corrige uuid UNIQUE REFERENCES public.embalagem_uso_pedido(id),
  motivo text,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX embalagem_uso_inicial_idx ON public.embalagem_uso_pedido(pedido_id)
  WHERE corrige IS NULL;

CREATE TABLE public.embalagem_uso_lote (
  uso_id uuid NOT NULL REFERENCES public.embalagem_uso_pedido(id),
  lote_id uuid NOT NULL REFERENCES public.insumo_lotes(id),
  movimento_id uuid NOT NULL REFERENCES public.insumo_movimentacoes(id),
  delta integer NOT NULL CHECK (delta <> 0),
  PRIMARY KEY (uso_id, lote_id, movimento_id)
);

ALTER TABLE public.embalagem_uso_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.embalagem_uso_lote ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.embalagem_uso_pedido, public.embalagem_uso_lote
  FROM PUBLIC,anon,authenticated,service_role;

-- As embalagens cadastradas neste fluxo saem da baixa da ficha técnica.
-- Preserva a função pública com sua autorização atual e não modifica o gatilho.
DO $$
DECLARE
  v_fonte text := replace(pg_get_functiondef(
    'neia_operacao.consumir_insumos_pedido_interno(uuid)'::regprocedure),chr(13),'');
  v_trecho text := 'WHERE fi.ficha_id = v_ficha.id';
BEGIN
  IF length(v_fonte)-length(replace(v_fonte,v_trecho,'')) <> length(v_trecho) THEN
    RAISE EXCEPTION 'contrato_consumo_ficha_divergente';
  END IF;
  EXECUTE replace(v_fonte, v_trecho, v_trecho || $filtro$
        AND NOT EXISTS (
          SELECT 1 FROM public.comercial_embalagens ce WHERE ce.insumo_id = fi.insumo_id
        )$filtro$);
END;
$$;

CREATE FUNCTION public.consultar_embalagens_pedido(p_pedido uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT (public.has_role(v_uid,'admin') OR public.has_role(v_uid,'producao')) THEN
    RAISE EXCEPTION 'sem_permissao_embalagens' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pedidos WHERE id = p_pedido) THEN
    RAISE EXCEPTION 'pedido_inexistente';
  END IF;
  RETURN jsonb_build_object(
    'versao', 1,
    'pode_corrigir', public.has_role(v_uid,'admin'),
    'uso', (
      SELECT jsonb_build_object('id',u.id,'consumidas',u.consumidas)
      FROM public.embalagem_uso_pedido u WHERE u.pedido_id = p_pedido
      AND NOT EXISTS (SELECT 1 FROM public.embalagem_uso_pedido seguinte WHERE seguinte.corrige = u.id)
    ),
    'embalagens', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',i.id,'nome',i.nome,'tipo',e.tipo,
                   'saldo',i.estoque_atual) ORDER BY i.nome,i.id)
      FROM public.comercial_embalagens e JOIN public.insumos i ON i.id = e.insumo_id
      WHERE i.ativo AND i.categoria = 'embalagem' AND i.unidade_base = 'un'
    ),'[]'::jsonb)
  );
END;
$$;

CREATE FUNCTION public.registrar_embalagens_pedido(
  p_pedido uuid, p_operacao uuid, p_consumidas jsonb, p_corrige uuid DEFAULT NULL, p_motivo text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(public.has_role(v_uid,'admin'),false);
  v_status text;
  v_operacao public.embalagem_uso_pedido%ROWTYPE;
  v_anterior public.embalagem_uso_pedido%ROWTYPE;
  v_motivo text := nullif(btrim(p_motivo),'');
  v_insumo record;
  v_lote record;
  v_devolver integer;
  v_usar integer;
  v_pecas integer;
  v_saldo numeric;
  v_mov uuid;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF v_uid IS NULL OR NOT (v_admin OR public.has_role(v_uid,'producao')) THEN
    RAISE EXCEPTION 'sem_permissao_embalagens' USING ERRCODE = '42501';
  END IF;
  IF p_pedido IS NULL OR p_operacao IS NULL OR jsonb_typeof(p_consumidas) IS DISTINCT FROM 'object'
     OR length(coalesce(v_motivo,'')) > 500 OR
     (p_corrige IS NULL AND p_consumidas = '{}'::jsonb) THEN
    RAISE EXCEPTION 'uso_embalagens_invalido';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_consumidas) e
             WHERE e.key !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                OR jsonb_typeof(e.value) <> 'number' OR e.value::text !~ '^[1-9][0-9]{0,5}$') THEN
    RAISE EXCEPTION 'quantidade_embalagem_invalida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_operacao::text,0));
  SELECT status::text INTO v_status FROM public.pedidos WHERE id = p_pedido FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pedido_inexistente'; END IF;
  SELECT * INTO v_operacao FROM public.embalagem_uso_pedido WHERE id = p_operacao;
  IF FOUND THEN
    IF ROW(v_operacao.pedido_id,v_operacao.consumidas,v_operacao.corrige,v_operacao.motivo,v_operacao.funcionario_id)
       IS DISTINCT FROM ROW(p_pedido,p_consumidas,p_corrige,v_motivo,v_uid) THEN
      RAISE EXCEPTION 'idempotencia_divergente';
    END IF;
    RETURN jsonb_build_object('status','registrado','id',p_operacao,'replay',true);
  END IF;

  SELECT * INTO v_anterior FROM public.embalagem_uso_pedido u WHERE u.pedido_id = p_pedido
    AND NOT EXISTS (SELECT 1 FROM public.embalagem_uso_pedido seguinte WHERE seguinte.corrige = u.id);
  IF p_corrige IS NOT NULL THEN
    IF NOT v_admin OR v_motivo IS NULL THEN RAISE EXCEPTION 'correcao_exige_admin_e_motivo'; END IF;
    IF v_anterior.id IS DISTINCT FROM p_corrige THEN RAISE EXCEPTION 'uso_desatualizado'; END IF;
    IF v_status = 'cancelado' AND EXISTS (
      SELECT 1 FROM jsonb_each_text(p_consumidas) e
      WHERE e.value::integer > coalesce((v_anterior.consumidas->>e.key)::integer,0)
    ) THEN RAISE EXCEPTION 'pedido_cancelado_sem_nova_baixa'; END IF;
  ELSIF v_anterior.id IS NOT NULL OR v_status NOT IN ('em_producao','pronto') THEN
    RAISE EXCEPTION 'pedido_ja_registrado_ou_status_invalido';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_consumidas) x(chave)
    LEFT JOIN public.comercial_embalagens e ON e.insumo_id = x.chave::uuid
    LEFT JOIN public.insumos i ON i.id = e.insumo_id
    WHERE i.id IS NULL OR NOT i.ativo OR i.categoria <> 'embalagem' OR i.unidade_base <> 'un'
      OR EXISTS (
        SELECT 1 FROM public.insumo_movimentacoes m
        WHERE m.insumo_id=i.id AND m.tipo='consumo' AND m.referencia=p_pedido::text
      )
  ) THEN RAISE EXCEPTION 'embalagem_invalida_ou_consumida_pela_ficha'; END IF;

  INSERT INTO public.embalagem_uso_pedido(id,pedido_id,funcionario_id,consumidas,corrige,motivo)
  VALUES (p_operacao,p_pedido,v_uid,p_consumidas,p_corrige,v_motivo);

  FOR v_insumo IN
    SELECT i.id, i.estoque_atual FROM public.insumos i
    WHERE id IN (
      SELECT x::uuid FROM jsonb_object_keys(p_consumidas) x
      UNION SELECT x::uuid FROM jsonb_object_keys(coalesce(v_anterior.consumidas,'{}')) x
    )
    ORDER BY i.id FOR UPDATE
  LOOP
    v_saldo := v_insumo.estoque_atual;
    v_devolver := coalesce((v_anterior.consumidas->>v_insumo.id::text)::integer,0);
    v_usar := coalesce((p_consumidas->>v_insumo.id::text)::integer,0);
    IF v_devolver > 0 THEN
      INSERT INTO public.insumo_movimentacoes(insumo_id,tipo,quantidade,saldo_antes,saldo_depois,referencia,usuario)
      VALUES (v_insumo.id,'entrada',v_devolver,v_saldo,v_saldo+v_devolver,'embalagem:'||p_operacao,v_uid) RETURNING id INTO v_mov;
      FOR v_lote IN
        SELECT l.id,-a.delta AS pecas FROM public.embalagem_uso_lote a
        JOIN public.insumo_lotes l ON l.id=a.lote_id
        WHERE a.uso_id=p_corrige AND l.insumo_id=v_insumo.id AND a.delta<0
        ORDER BY l.id FOR UPDATE OF l
      LOOP
        UPDATE public.insumo_lotes SET restante=restante+v_lote.pecas WHERE id=v_lote.id;
        INSERT INTO public.embalagem_uso_lote VALUES (p_operacao,v_lote.id,v_mov,v_lote.pecas);
        v_devolver := v_devolver-v_lote.pecas;
      END LOOP;
      IF v_devolver <> 0 THEN RAISE EXCEPTION 'historico_lote_embalagem_inconsistente'; END IF;
      v_saldo := v_saldo + coalesce((v_anterior.consumidas->>v_insumo.id::text)::integer,0);
    END IF;
    IF v_usar > 0 THEN
      IF v_saldo < v_usar THEN RAISE EXCEPTION 'saldo_embalagem_insuficiente'; END IF;
      INSERT INTO public.insumo_movimentacoes(insumo_id,tipo,quantidade,saldo_antes,saldo_depois,referencia,usuario)
      VALUES (v_insumo.id,'consumo',v_usar,v_saldo,v_saldo-v_usar,'embalagem:'||p_operacao,v_uid) RETURNING id INTO v_mov;
      FOR v_lote IN
        SELECT id,restante FROM public.insumo_lotes WHERE insumo_id=v_insumo.id
        AND restante >= 1 AND (validade IS NULL OR validade >= v_hoje)
        ORDER BY validade NULLS LAST,created_at,id FOR UPDATE
      LOOP
        EXIT WHEN v_usar=0;
        v_pecas := least(v_usar,floor(v_lote.restante));
        UPDATE public.insumo_lotes SET restante=restante-v_pecas WHERE id=v_lote.id;
        INSERT INTO public.embalagem_uso_lote VALUES (p_operacao,v_lote.id,v_mov,-v_pecas);
        v_usar := v_usar-v_pecas;
      END LOOP;
      IF v_usar <> 0 THEN RAISE EXCEPTION 'lotes_embalagem_insuficientes'; END IF;
      v_saldo := v_saldo - (p_consumidas->>v_insumo.id::text)::integer;
    END IF;
    UPDATE public.insumos SET estoque_atual=v_saldo,updated_at=now() WHERE id=v_insumo.id;
  END LOOP;
  RETURN jsonb_build_object('status','registrado','id',p_operacao);
END;
$$;
REVOKE ALL ON FUNCTION public.consultar_embalagens_pedido(uuid),
  public.registrar_embalagens_pedido(uuid,uuid,jsonb,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.consultar_embalagens_pedido(uuid),
  public.registrar_embalagens_pedido(uuid,uuid,jsonb,uuid,text) TO authenticated;

COMMIT;
