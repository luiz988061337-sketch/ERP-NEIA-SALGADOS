-- Proposta local. Preserva criação, pagamentos e cancelamento nas RPCs existentes.
BEGIN;

DO $$
BEGIN
  IF current_user <> (
    SELECT pg_get_userbyid(proowner)
      FROM pg_proc
     WHERE oid = 'public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure
  ) THEN
    RAISE EXCEPTION 'executor_deve_ser_proprietario_da_rpc_de_pedidos';
  END IF;
END;
$$;

ALTER TABLE public.pedido_itens
  ADD COLUMN kit_chave text,
  ADD COLUMN kit_unidades_por_combo integer,
  ADD CONSTRAINT pedido_itens_kit_coerente CHECK (
    (kit_chave IS NULL AND kit_unidades_por_combo IS NULL) OR
    (kit_chave IS NOT NULL AND kit_unidades_por_combo IS NOT NULL AND
     kit_unidades_por_combo > 0 AND produto_id IS NULL)
  );

ALTER TABLE public.pedido_item_componentes
  ADD COLUMN tipo_comercial text CHECK (tipo_comercial IN ('salgado', 'bebida')),
  ADD COLUMN nome_snapshot text;

-- Só é chamado pela RPC de pedidos após autenticação e validação do canal.
CREATE FUNCTION public.compor_kit_e02_9_2(p_chave text, p_canal text)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_combo public.comercial_combos%ROWTYPE;
  v_salgados bigint;
  v_total bigint;
  v_validos boolean;
  v_distintos bigint;
  v_qtd bigint;
  v_componentes jsonb;
BEGIN
  SELECT * INTO v_combo FROM public.comercial_combos WHERE chave = p_chave FOR SHARE;
  IF NOT FOUND OR NOT v_combo.disponivel OR v_combo.composicao <> 'fixa'
     OR p_chave LIKE 'e02-9-1-%'
     OR (p_canal = 'checkout' AND NOT v_combo.disponivel_cardapio)
     OR (p_canal IN ('pdv','atendente') AND NOT v_combo.disponivel_pdv) THEN
    RETURN jsonb_build_object('status','kit_indisponivel');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.reserva_proveniencia_config WHERE id AND controlado) THEN
    RETURN jsonb_build_object('status','kit_regime_de_reserva_inativo');
  END IF;

  WITH partes AS (
    SELECT s.produto_id, cs.quantidade, 'salgado'::text AS tipo, s.nome
      FROM public.comercial_combo_sabores cs
      JOIN public.sabores_estoque s ON s.chave = cs.sabor_chave
     WHERE cs.combo_chave = p_chave
    UNION ALL
    SELECT b.produto_id, cb.quantidade, 'bebida', b.nome
      FROM public.comercial_combo_bebidas cb
      JOIN public.comercial_bebidas b ON b.chave = cb.bebida_chave
     WHERE cb.combo_chave = p_chave
  )
  SELECT coalesce(sum(quantidade) FILTER (WHERE tipo = 'salgado'), 0),
         coalesce(sum(quantidade), 0), count(DISTINCT produto_id), count(*),
         coalesce(bool_and(produto_id IS NOT NULL AND quantidade > 0), false),
         jsonb_agg(jsonb_build_object('produto_id', produto_id, 'quantidade', quantidade,
                                    'tipo', tipo, 'nome', nome) ORDER BY produto_id)
    INTO v_salgados, v_total, v_distintos, v_qtd, v_validos, v_componentes
    FROM partes;
  IF NOT v_validos OR v_distintos <> v_qtd OR v_salgados <> v_combo.quantidade_base
     OR v_total <= v_salgados OR v_total > 2147483647 THEN
    RETURN jsonb_build_object('status','kit_composicao_invalida');
  END IF;
  RETURN jsonb_build_object('status','ok', 'nome',v_combo.nome,
    'preco', (v_combo.preco_base_centavos - coalesce(v_combo.desconto_centavos,0)) / 100.0,
    'unidades',v_total, 'componentes',v_componentes);
END;
$$;
REVOKE ALL ON FUNCTION public.compor_kit_e02_9_2(text,text) FROM PUBLIC,anon,authenticated,service_role;

-- Executada com os produtos já bloqueados pela criação (mesma ordem do estoque).
CREATE FUNCTION public.validar_estoque_kit_e02_9_2(p_itens jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  WITH item AS (
    SELECT e FROM jsonb_array_elements(p_itens) e
  ), partes AS (
    SELECT (e->>'produto_id')::uuid AS produto, (e->>'quantidade')::bigint AS quantidade,
           false AS kit FROM item WHERE nullif(btrim(e->>'produto_id'),'') IS NOT NULL
    UNION ALL
    SELECT (c->>'produto_id')::uuid, (c->>'quantidade')::bigint, e ? 'kit_chave'
      FROM item CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(e->'componentes') = 'array' THEN e->'componentes' ELSE '[]'::jsonb END
      ) c
  ), demanda AS (
    SELECT produto, sum(quantidade) AS quantidade FROM partes GROUP BY produto HAVING bool_or(kit)
  )
  SELECT coalesce(
    (SELECT jsonb_build_object('status', CASE
       WHEN NOT p.disponivel THEN 'produto_indisponivel'
       WHEN l.total = 0 THEN 'estoque_desconhecido'
       ELSE 'estoque_insuficiente' END, 'produto_id', d.produto, 'solicitado', d.quantidade)
       FROM demanda d JOIN public.produtos p ON p.id = d.produto
       CROSS JOIN LATERAL (
         SELECT count(*) AS total, coalesce(sum(restante) FILTER (
           WHERE status = 'ativo' AND (validade IS NULL OR validade >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)),0) AS saldo
           FROM public.lotes WHERE produto_id = d.produto
       ) l
       CROSS JOIN LATERAL (
         SELECT coalesce(sum(greatest(r.quantidade - coalesce(c.consumido,0),0)),0) AS saldo
           FROM public.reservas_estoque r
           LEFT JOIN LATERAL (
             SELECT sum(quantidade) AS consumido FROM public.reserva_consumos c WHERE c.reserva_id = r.id
           ) c ON true
          WHERE r.produto_id = d.produto AND r.status = 'ativa'
       ) r
      WHERE NOT p.disponivel OR l.total = 0 OR d.quantidade > least(p.estoque,l.saldo-r.saldo)
      ORDER BY d.produto LIMIT 1), '{"status":"ok"}'::jsonb);
$$;
REVOKE ALL ON FUNCTION public.validar_estoque_kit_e02_9_2(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE public.kit_conferencia_bebidas (
  pedido_id uuid PRIMARY KEY REFERENCES public.pedidos(id),
  operacao uuid NOT NULL UNIQUE,
  funcionario_id uuid NOT NULL,
  conferido_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kit_conferencia_bebidas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kit_conferencia_bebidas FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.kit_conferencia_bebidas TO authenticated;
CREATE POLICY kit_conferencia_bebidas_equipe ON public.kit_conferencia_bebidas
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'producao')
    OR public.has_role(auth.uid(),'atendente')
  );

CREATE FUNCTION public.conferir_bebidas_kit(p_pedido uuid,p_operacao uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_item record;
  v_reserva record;
  v_restante bigint;
  v_pegar integer;
  v_resposta jsonb;
BEGIN
  IF v_uid IS NULL OR NOT (public.has_role(v_uid,'admin') OR public.has_role(v_uid,'producao')
                           OR public.has_role(v_uid,'atendente')) THEN
    RAISE EXCEPTION 'sem_permissao_conferir_bebidas' USING ERRCODE='42501';
  END IF;
  IF p_pedido IS NULL OR p_operacao IS NULL THEN RAISE EXCEPTION 'conferencia_invalida'; END IF;
  SELECT status::text INTO v_status FROM public.pedidos WHERE id=p_pedido FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.kit_conferencia_bebidas WHERE pedido_id=p_pedido) THEN
    RETURN jsonb_build_object('status','ja_conferido');
  END IF;
  -- A barreira de retirada física exige consumo antes de entrar em produção.
  IF v_status IS NULL OR v_status NOT IN ('recebido','em_producao','pronto') THEN
    RAISE EXCEPTION 'pedido_fora_da_conferencia';
  END IF;
  -- Protege contra uma execução sobre a versão antiga que só gravava consumo
  -- lógico, sem retirar lotes. O preflight de publicação confere o hash real.
  IF position('UPDATE public.lotes SET restante' IN
     pg_get_functiondef('public.registrar_consumo_reserva(uuid,integer,uuid,uuid,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'contrato_consumo_fisico_ausente';
  END IF;

  INSERT INTO public.kit_conferencia_bebidas(pedido_id,operacao,funcionario_id)
  VALUES(p_pedido,p_operacao,v_uid);
  FOR v_item IN
    SELECT c.produto_id, sum(c.quantidade) AS quantidade
      FROM public.pedido_itens i JOIN public.pedido_item_componentes c ON c.pedido_item_id=i.id
     WHERE i.pedido_id=p_pedido AND i.kit_chave IS NOT NULL AND c.tipo_comercial='bebida'
     GROUP BY c.produto_id ORDER BY c.produto_id
  LOOP
    v_restante := v_item.quantidade;
    FOR v_reserva IN
      SELECT r.id, r.quantidade-coalesce((
        SELECT sum(a.quantidade) FROM public.reserva_consumos a WHERE a.reserva_id=r.id),0) AS saldo
        FROM public.reservas_estoque r WHERE r.pedido_id=p_pedido
          AND r.produto_id=v_item.produto_id AND r.status='ativa'
       ORDER BY r.id
    LOOP
      EXIT WHEN v_restante=0;
      v_pegar := least(v_restante,v_reserva.saldo);
      IF v_pegar <= 0 THEN CONTINUE; END IF;
      v_resposta := public.registrar_consumo_reserva(v_reserva.id,v_pegar,
        md5(p_operacao::text||':'||v_reserva.id::text)::uuid,v_item.produto_id,'Conferência de bebidas do kit');
      IF v_resposta->>'status' IS DISTINCT FROM 'consumido' THEN
        RAISE EXCEPTION 'consumo_bebida_recusado' USING DETAIL=v_resposta::text;
      END IF;
      v_restante := v_restante-v_pegar;
    END LOOP;
    IF v_restante <> 0 THEN RAISE EXCEPTION 'reserva_bebida_insuficiente'; END IF;
  END LOOP;
  IF NOT FOUND THEN RAISE EXCEPTION 'pedido_sem_bebidas_de_kit'; END IF;
  RETURN jsonb_build_object('status','conferido');
END;
$$;
REVOKE ALL ON FUNCTION public.conferir_bebidas_kit(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.conferir_bebidas_kit(uuid,uuid) TO authenticated;

-- Alterações cirúrgicas na versão instalada. Âncoras ausentes/duplicadas abortam a
-- transação; nenhuma definição de pagamento ou de caixa é substituída.
CREATE FUNCTION pg_temp.substituir_trecho(p_fonte text,p_antes text,p_depois text)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF (length(p_fonte) - length(replace(p_fonte,p_antes,''))) <> length(p_antes) THEN
    RAISE EXCEPTION 'contrato_e02_9_2_divergente: %', left(p_antes,100);
  END IF;
  RETURN replace(p_fonte,p_antes,p_depois);
END;
$$;

DO $$
DECLARE
  v_fonte text;
  v_funcao regprocedure;
BEGIN
  FOREACH v_funcao IN ARRAY ARRAY[
    'public.reservar_pedido_atomico(uuid)'::regprocedure,
    'public.liberar_pedido_atomico(uuid)'::regprocedure
  ] LOOP
    v_fonte := replace(pg_get_functiondef(v_funcao),chr(13),'');
    EXECUTE pg_temp.substituir_trecho(v_fonte, '), 0) <> i.quantidade',
      '), 0) <> i.quantidade::bigint * coalesce(i.kit_unidades_por_combo,1)');
  END LOOP;

  v_fonte := replace(pg_get_functiondef('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure),chr(13),'');
  v_fonte := pg_temp.substituir_trecho(v_fonte,'  v_elem           jsonb;', $novo$
  v_elem           jsonb;
  v_itens_resolvidos jsonb := '[]'::jsonb;
  v_kit jsonb;
  v_kit_chave text;
  v_kits jsonb := '{}'::jsonb;
  v_componentes jsonb;
$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,
    '                 WHEN NULLIF(btrim(e.valor->>''produto_id''), '''') IS NULL', $novo$
                 WHEN e.valor ? 'kit_chave' THEN 'K:' || coalesce(e.valor->>'kit_chave','') || ':' ||
                   (CASE WHEN (e.valor->>'quantidade') ~ '^[1-9][0-9]{0,8}$'
                         THEN (e.valor->>'quantidade')::int ELSE 0 END)::text
                 WHEN NULLIF(btrim(e.valor->>'produto_id'), '') IS NULL$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,
    '                 WHEN i.produto_id IS NULL', $novo$
                 WHEN i.kit_chave IS NOT NULL THEN 'K:' || i.kit_chave || ':' || i.quantidade::text
                 WHEN i.produto_id IS NULL$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,'  -- 1.6.1 Formato dos identificadores (evita cast invalido mais adiante).', $novo$
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_itens) e WHERE e ? 'kit_chave') THEN
    FOR v_kit_chave IN
      SELECT DISTINCT e->>'kit_chave' FROM jsonb_array_elements(v_itens) e WHERE e ? 'kit_chave' ORDER BY 1
    LOOP
      IF v_kit_chave IS NULL OR v_kit_chave !~ '^[a-zA-Z0-9:_-]{3,120}$' THEN
        RETURN jsonb_build_object('status','kit_invalido');
      END IF;
      v_kit := public.compor_kit_e02_9_2(v_kit_chave,v_canal);
      IF v_kit->>'status' <> 'ok' THEN RETURN v_kit; END IF;
      v_kits := jsonb_set(v_kits,ARRAY[v_kit_chave],v_kit);
    END LOOP;
    FOR v_elem IN SELECT e FROM jsonb_array_elements(v_itens) e LOOP
      IF v_elem ? 'kit_chave' THEN
        IF coalesce(v_elem->>'quantidade','') !~ '^[1-9][0-9]{0,8}$'
           OR nullif(btrim(v_elem->>'produto_id'),'') IS NOT NULL
           OR (v_elem ? 'componentes' AND v_elem->'componentes' <> '[]'::jsonb) THEN
          RETURN jsonb_build_object('status','kit_invalido');
        END IF;
        v_qtd := (v_elem->>'quantidade')::integer;
        v_kit := v_kits->(v_elem->>'kit_chave');
        IF v_qtd::bigint * (v_kit->>'unidades')::bigint > 999999999 THEN
          RETURN jsonb_build_object('status','kit_quantidade_invalida');
        END IF;
        SELECT jsonb_agg(c || jsonb_build_object('quantidade',(c->>'quantidade')::integer*v_qtd)
                         ORDER BY c->>'produto_id')
          INTO v_componentes FROM jsonb_array_elements(v_kit->'componentes') c;
        v_elem := v_elem || jsonb_build_object('componentes',v_componentes);
      END IF;
      v_itens_resolvidos := v_itens_resolvidos || jsonb_build_array(v_elem);
    END LOOP;
    v_itens := v_itens_resolvidos;
  END IF;

  -- 1.6.1 Formato dos identificadores (evita cast invalido mais adiante).$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,'  -- 1.6.3 Subtotal e regras comerciais.', $novo$
  IF v_kits <> '{}'::jsonb THEN
    v_kit := public.validar_estoque_kit_e02_9_2(v_itens);
    IF v_kit->>'status' <> 'ok' THEN RETURN v_kit; END IF;
  END IF;
  -- 1.6.3 Subtotal e regras comerciais.$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,$antes$
    IF v_pid IS NULL THEN
      -- ADAPTACAO CUTOVER 0102: montagem (item sem produto_id) falha fechado.$antes$,$novo$
    IF v_elem ? 'kit_chave' THEN
      v_preco := (v_kits->(v_elem->>'kit_chave')->>'preco')::numeric;
      v_subtotal := v_subtotal + v_preco * v_qtd;
      v_linhas := v_linhas + 1;
      CONTINUE;
    END IF;
    IF v_pid IS NULL THEN
      -- ADAPTACAO CUTOVER 0102: montagem (item sem produto_id) falha fechado.$novo$);
  v_fonte := pg_temp.substituir_trecho(v_fonte,$antes$
      IF v_pid IS NULL THEN
        -- ADAPTACAO CUTOVER 0102: caminho morto (inacessivel)$antes$,$novo$
      IF v_elem ? 'kit_chave' THEN
        v_kit_chave := v_elem->>'kit_chave';
        v_kit := v_kits->v_kit_chave;
        INSERT INTO public.pedido_itens (pedido_id,produto_id,nome,preco_unitario,quantidade,kit_chave,kit_unidades_por_combo)
        VALUES (p_id,NULL,v_kit->>'nome',(v_kit->>'preco')::numeric,v_qtd,v_kit_chave,(v_kit->>'unidades')::integer)
        RETURNING id INTO v_item_id;
        INSERT INTO public.pedido_item_componentes (pedido_item_id,produto_id,quantidade,tipo_comercial,nome_snapshot)
        SELECT v_item_id,(c->>'produto_id')::uuid,(c->>'quantidade')::integer,c->>'tipo',c->>'nome'
          FROM jsonb_array_elements(v_elem->'componentes') c;
        CONTINUE;
      END IF;
      IF v_pid IS NULL THEN
        -- ADAPTACAO CUTOVER 0102: caminho morto (inacessivel)$novo$);
  EXECUTE v_fonte;
END;
$$;

COMMIT;
