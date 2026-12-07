-- E02.10.7. Preço e disponibilidade comercial decididos na transação de venda.
BEGIN;

DO $$
BEGIN
  IF current_user <> 'postgres'
     OR md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure))
         <> '811ecf6606108cbea0c7c42e5da36fff' THEN
    RAISE EXCEPTION 'executor ou contrato 0145 divergente';
  END IF;
END;
$$;

ALTER TABLE public.pedido_itens
  ALTER COLUMN preco_unitario TYPE numeric(16,6),
  ADD COLUMN modalidade_comercial text CHECK (modalidade_comercial IN ('sabor-50','congelado','bebida','monte-combo'));

CREATE FUNCTION public.saldo_fisico_comercial(p_produto uuid)
RETURNS TABLE (fisico bigint, reservado bigint, disponivel bigint)
LANGUAGE sql STABLE SET search_path = pg_catalog
AS $$
  WITH lotes AS (
    SELECT CASE WHEN count(*) > 0 OR EXISTS (
      SELECT FROM public.estoque_movimentacoes m
       WHERE m.produto_id = p_produto AND m.lote_id IS NOT NULL
    ) THEN coalesce(sum(l.restante) FILTER (
      WHERE l.status = 'ativo' AND l.restante > 0
        AND (l.validade IS NULL OR l.validade >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
    ),0) END AS fisico
    FROM public.lotes l WHERE l.produto_id = p_produto
  ), reservas AS (
    SELECT coalesce(sum(greatest(r.quantidade - coalesce(consumos.quantidade, 0), 0)),0)::bigint AS reservado
    FROM public.reservas_estoque r
    LEFT JOIN LATERAL (
      SELECT sum(c.quantidade) AS quantidade FROM public.reserva_consumos c WHERE c.reserva_id = r.id
    ) consumos ON true
    WHERE r.produto_id = p_produto AND r.status = 'ativa'
  )
  SELECT l.fisico, r.reservado, CASE WHEN l.fisico IS NOT NULL THEN greatest(l.fisico - r.reservado, 0) END
  FROM lotes l CROSS JOIN reservas r;
$$;

CREATE FUNCTION public.produtos_comerciais_canal(p_canal text)
RETURNS TABLE (
  produto_id uuid, nome text, sabor_chave text, categoria text, bebida_chave text,
  monte_combo boolean, venda_sabor_50 boolean, venda_congelada boolean,
  disponivel_pdv boolean, disponivel_cardapio boolean, liberado boolean,
  preco_monte_50_centavos integer, preco_sabor_50_centavos integer,
  preco_congelado_centavos integer, preco_bebida_centavos integer,
  fisico bigint, reservado bigint, disponivel bigint
)
LANGUAGE sql STABLE SET search_path = pg_catalog
AS $$
  SELECT p.id, p.nome, s.chave, s.categoria::text, b.chave,
    coalesce(cfg.monte_combo,false), coalesce(cfg.venda_sabor_50,false), coalesce(cfg.venda_congelada,false),
    coalesce(cfg.disponivel_pdv,false), coalesce(cfg.disponivel_cardapio,false),
    p.disponivel AND CASE p_canal WHEN 'checkout' THEN coalesce(cfg.disponivel_cardapio,false)
      ELSE coalesce(cfg.disponivel_pdv,false) END,
    mp.preco_centavos, coalesce(cfg.preco_sabor_50_centavos, sp.preco_centavos),
    coalesce(cfg.preco_congelado_centavos, cp.preco_centavos), b.preco_centavos,
    saldo.fisico, saldo.reservado, CASE WHEN saldo.disponivel IS NOT NULL THEN least(saldo.disponivel,p.estoque) END
  FROM public.produtos p
  LEFT JOIN public.sabores_estoque_vinculos v ON v.produto_id = p.id AND v.ativo
  LEFT JOIN public.sabores_estoque s ON s.chave = v.chave AND s.produto_id = p.id
  LEFT JOIN public.comercial_bebidas b ON b.produto_id = p.id
  LEFT JOIN public.comercial_produto_config cfg ON cfg.produto_id = p.id
  LEFT JOIN public.comercial_categoria_precos mp ON mp.categoria_sabor = s.categoria AND mp.modalidade = 'monte_combo'
  LEFT JOIN public.comercial_categoria_precos sp ON sp.categoria_sabor = s.categoria AND sp.modalidade = 'sabor_50'
  LEFT JOIN public.comercial_categoria_precos cp ON cp.categoria_sabor = s.categoria AND cp.modalidade = 'congelado'
  CROSS JOIN LATERAL public.saldo_fisico_comercial(p.id) saldo
  WHERE (s.chave IS NOT NULL) <> (b.chave IS NOT NULL);
$$;

CREATE FUNCTION public.consultar_catalogo_comercial_venda(p_canal text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_usuario uuid := auth.uid();
  v_reserva boolean := EXISTS (SELECT FROM public.reserva_proveniencia_config WHERE id AND controlado);
BEGIN
  IF p_canal IS NULL OR p_canal NOT IN ('checkout','pdv','cadastro') OR
     (p_canal = 'pdv' AND NOT (coalesce(public.has_role(v_usuario,'admin'),false)
                            OR coalesce(public.has_role(v_usuario,'atendente'),false))) OR
     (p_canal = 'cadastro' AND NOT coalesce(public.has_role(v_usuario,'admin'),false)) THEN
    RAISE EXCEPTION 'catalogo_sem_permissao' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'reserva_controlada', v_reserva,
    'produtos', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.produto_id),'[]')
      FROM public.produtos_comerciais_canal(p_canal) p
      WHERE p_canal <> 'checkout' OR p.disponivel_cardapio),
    'excecoes', CASE WHEN p_canal = 'cadastro' THEN (
      SELECT coalesce(jsonb_object_agg(cfg.produto_id, to_jsonb(cfg)),'{}')
      FROM public.comercial_produto_config cfg
    ) ELSE '{}' END,
    'precos', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY categoria_sabor, modalidade),'[]')
      FROM public.comercial_categoria_precos p),
    'combos', (SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object(
        'sabores', (SELECT coalesce(jsonb_object_agg(s.sabor_chave,s.quantidade)
          FILTER (WHERE s.quantidade IS NOT NULL),'{}') FROM public.comercial_combo_sabores s WHERE s.combo_chave = c.chave),
        'sabores_permitidos', (SELECT coalesce(jsonb_agg(s.sabor_chave ORDER BY s.sabor_chave),'[]')
          FROM public.comercial_combo_sabores s WHERE s.combo_chave = c.chave),
        'bebidas', (SELECT coalesce(jsonb_object_agg(b.bebida_chave,b.quantidade),'{}')
          FROM public.comercial_combo_bebidas b WHERE b.combo_chave = c.chave)
      ) ORDER BY c.chave),'[]') FROM public.comercial_combos c
      WHERE p_canal <> 'checkout' OR (c.disponivel AND c.disponivel_cardapio))
  );
END;
$$;

CREATE FUNCTION public.validar_ativacao_comercial_produto()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM 1 FROM public.produtos WHERE id = NEW.produto_id FOR UPDATE;
  IF NOT (NEW.disponivel_cardapio OR NEW.disponivel_pdv) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND (NOT NEW.disponivel_cardapio OR OLD.disponivel_cardapio)
     AND (NOT NEW.disponivel_pdv OR OLD.disponivel_pdv) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT FROM public.saldo_fisico_comercial(NEW.produto_id) WHERE disponivel > 0) THEN
    RAISE EXCEPTION 'ativacao_exige_estoque_fisico';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER comercial_produto_exige_inventario
BEFORE INSERT OR UPDATE OF disponivel_pdv, disponivel_cardapio ON public.comercial_produto_config
FOR EACH ROW EXECUTE FUNCTION public.validar_ativacao_comercial_produto();

CREATE FUNCTION public.resolver_item_comercial(p_item jsonb, p_canal text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = pg_catalog AS $$
DECLARE
  v_id uuid := nullif(btrim(p_item->>'produto_id'),'')::uuid;
  v_modo text := nullif(p_item->>'modalidade','');
  v_qtd integer := (p_item->>'quantidade')::integer;
  v_prod record;
  v_cat text;
  v_cents integer;
  v_preco numeric;
  v_nome text;
  v_quantidade bigint;
  v_total integer;
  v_comercial integer;
BEGIN
  IF v_qtd <= 0 THEN RETURN jsonb_build_object('status','quantidade_invalida'); END IF;
  IF v_id IS NOT NULL THEN
    SELECT * INTO v_prod FROM public.produtos_comerciais_canal(p_canal) WHERE produto_id = v_id;
    IF NOT FOUND OR NOT v_prod.liberado THEN
      RETURN jsonb_build_object('status','produto_indisponivel','produto_id',v_id);
    END IF;
    IF v_modo IS NULL OR v_modo = 'catalogo' THEN
      v_modo := CASE WHEN v_prod.bebida_chave IS NOT NULL THEN 'bebida' ELSE 'sabor-50' END;
    END IF;
    IF p_item ? 'sabor_chave' AND p_item->>'sabor_chave' IS DISTINCT FROM v_prod.sabor_chave THEN
      RETURN jsonb_build_object('status','vinculo_comercial_divergente','produto_id',v_id);
    END IF;
    v_cents := CASE
      WHEN v_modo = 'bebida' AND v_prod.bebida_chave IS NOT NULL THEN v_prod.preco_bebida_centavos
      WHEN v_modo = 'sabor-50' AND v_prod.venda_sabor_50 AND v_qtd % 50 = 0 THEN v_prod.preco_sabor_50_centavos
      WHEN v_modo = 'congelado' AND v_prod.venda_congelada THEN v_prod.preco_congelado_centavos
    END;
    v_nome := v_prod.nome;
  ELSE
    IF v_modo IS NULL THEN v_modo := 'monte-combo'; END IF;
    IF v_modo <> 'monte-combo' OR v_qtd % 50 <> 0
       OR jsonb_typeof(p_item->'componentes') IS DISTINCT FROM 'array' OR p_item ? 'combo_chave' THEN
      RETURN jsonb_build_object('status','montagem_sem_modelagem');
    END IF;
    SELECT sum((c->>'quantidade')::bigint), count(*),
           count(p.produto_id) FILTER (WHERE p.liberado AND p.monte_combo AND p.sabor_chave IS NOT NULL),
           min(p.categoria), min(p.preco_monte_50_centavos)
      INTO v_quantidade, v_total, v_comercial, v_cat, v_cents
    FROM jsonb_array_elements(p_item->'componentes') c
    LEFT JOIN public.produtos_comerciais_canal(p_canal) p ON p.produto_id = (c->>'produto_id')::uuid;
    IF v_total = 0 OR v_total <> v_comercial OR v_quantidade <> v_qtd OR EXISTS (
      SELECT FROM jsonb_array_elements(p_item->'componentes') c
      JOIN public.produtos_comerciais_canal(p_canal) p ON p.produto_id = (c->>'produto_id')::uuid
      WHERE p.categoria IS DISTINCT FROM v_cat
    ) THEN
      RETURN jsonb_build_object('status','montagem_soma_divergente');
    END IF;
    IF EXISTS (
      SELECT FROM public.comercial_combos c WHERE c.composicao='personalizada'
        AND c.categoria = CASE v_cat WHEN 'fritos' THEN 'Fritos' WHEN 'mini-pasteis' THEN 'Mini Pastéis'
          WHEN 'assados' THEN 'Assados' WHEN 'empadas' THEN 'Mini Empadas' WHEN 'mini-pizzas' THEN 'Mini Pizzas' END
    ) AND NOT EXISTS (
      SELECT FROM public.comercial_combos c WHERE c.composicao='personalizada' AND c.disponivel
        AND c.categoria = CASE v_cat WHEN 'fritos' THEN 'Fritos' WHEN 'mini-pasteis' THEN 'Mini Pastéis'
          WHEN 'assados' THEN 'Assados' WHEN 'empadas' THEN 'Mini Empadas' WHEN 'mini-pizzas' THEN 'Mini Pizzas' END
        AND CASE p_canal WHEN 'checkout' THEN c.disponivel_cardapio ELSE c.disponivel_pdv END
        AND NOT EXISTS (
          SELECT FROM jsonb_array_elements(p_item->'componentes') e
          JOIN public.produtos_comerciais_canal(p_canal) produto ON produto.produto_id = (e->>'produto_id')::uuid
          WHERE NOT EXISTS (SELECT FROM public.comercial_combo_sabores permitido
            WHERE permitido.combo_chave = c.chave AND permitido.sabor_chave = produto.sabor_chave)
        )
    ) THEN
      RETURN jsonb_build_object('status','montagem_sem_modelagem');
    END IF;
    v_nome := 'Monte seu Combo';
  END IF;

  IF v_cents IS NULL OR v_cents <= 0 THEN
    RETURN jsonb_build_object('status','preco_comercial_indisponivel','produto_id',v_id);
  END IF;
  v_preco := v_cents::numeric / CASE WHEN v_modo IN ('sabor-50','monte-combo') THEN 5000 ELSE 100 END;
  IF p_item ? 'preco' AND (
      jsonb_typeof(p_item->'preco') IS DISTINCT FROM 'number'
      OR round((p_item->>'preco')::numeric,6) IS DISTINCT FROM round(v_preco,6)
  ) THEN
    RETURN jsonb_build_object('status','preco_comercial_divergente','produto_id',v_id);
  END IF;
  RETURN jsonb_build_object('status','ok','preco',v_preco,'nome',v_nome,'modalidade',v_modo);
END;
$$;

REVOKE ALL ON FUNCTION public.saldo_fisico_comercial(uuid), public.produtos_comerciais_canal(text),
  public.validar_ativacao_comercial_produto(), public.resolver_item_comercial(jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.consultar_catalogo_comercial_venda(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consultar_catalogo_comercial_venda(text) TO anon, authenticated;

CREATE FUNCTION public.salvar_precos_categorias_comerciais(p_precos jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN
    RAISE EXCEPTION 'precos_sem_permissao' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_precos) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_precos) NOT BETWEEN 1 AND 15
     OR EXISTS (SELECT FROM jsonb_array_elements(p_precos) e
       WHERE jsonb_typeof(e) <> 'object' OR
         coalesce(e->>'categoria_sabor','') NOT IN ('fritos','mini-pasteis','assados','empadas','mini-pizzas')
         OR coalesce(e->>'modalidade','') NOT IN ('monte_combo','sabor_50','congelado')
         OR NOT (e ? 'preco_centavos')
         OR (e->'preco_centavos' <> 'null' AND
            (jsonb_typeof(e->'preco_centavos') <> 'number' OR (e->>'preco_centavos') !~ '^[1-9][0-9]{0,8}$'))
     ) OR EXISTS (
       SELECT FROM jsonb_array_elements(p_precos) e
       GROUP BY e->>'categoria_sabor', e->>'modalidade' HAVING count(*) > 1
     ) THEN RAISE EXCEPTION 'precos_invalidos'; END IF;

  DELETE FROM public.comercial_categoria_precos p
  USING jsonb_array_elements(p_precos) e
  WHERE p.categoria_sabor=e->>'categoria_sabor' AND p.modalidade=e->>'modalidade'
    AND e->'preco_centavos'='null';
  INSERT INTO public.comercial_categoria_precos(categoria_sabor,modalidade,preco_centavos)
  SELECT e->>'categoria_sabor',e->>'modalidade',(e->>'preco_centavos')::integer
    FROM jsonb_array_elements(p_precos) e WHERE e->'preco_centavos'<>'null'
  ON CONFLICT (categoria_sabor,modalidade) DO UPDATE
    SET preco_centavos=excluded.preco_centavos, updated_at=now();
  INSERT INTO public.admin_logs(actor,acao,detalhe) VALUES
    (auth.uid(),'catalogo_precos_categoria',p_precos::text);
END;
$$;
REVOKE ALL ON FUNCTION public.salvar_precos_categorias_comerciais(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.salvar_precos_categorias_comerciais(jsonb) TO authenticated;

-- Recebimentos e encaminhamentos históricos mantêm as permissões específicas.
-- Criação direta de pedidos/itens perde o acesso. A gravação ocorre na RPC.
REVOKE INSERT ON public.pedidos FROM PUBLIC, anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON public.pedido_itens, public.pedido_item_componentes
  FROM PUBLIC, anon, authenticated, service_role;

-- Mantém a reserva e a liquidação existentes. A alteração abre também combos
-- fixos sem bebida, com quantidade comercial em múltiplos da composição original.
CREATE FUNCTION pg_temp.trocar(p_sql text,p_antigo text,p_novo text)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF length(p_sql) - length(replace(p_sql,p_antigo,'')) <> length(p_antigo) THEN
    RAISE EXCEPTION 'ancora_comercial_divergente: %', left(p_antigo,120);
  END IF;
  RETURN replace(p_sql,p_antigo,p_novo);
END;
$$;

DO $$
DECLARE
  v_sql text;
  v_inicio integer;
  v_fim integer;
  v_dono name;
BEGIN
  v_sql := replace(pg_get_functiondef('public.compor_kit_e02_9_2(text,text)'::regprocedure),chr(13),'');
  v_sql := pg_temp.trocar(v_sql,$a$     OR p_chave LIKE 'e02-9-1-%'
$a$,'');
  v_sql := pg_temp.trocar(v_sql,'OR v_total <= v_salgados','OR v_total < v_salgados');
  v_sql := pg_temp.trocar(v_sql,
    'JOIN public.sabores_estoque s ON s.chave = cs.sabor_chave', $a$JOIN public.sabores_estoque s ON s.chave = cs.sabor_chave
      JOIN public.sabores_estoque_vinculos v ON v.chave = s.chave AND v.produto_id = s.produto_id AND v.ativo$a$);
  EXECUTE v_sql;

  v_sql := replace(pg_get_functiondef('public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure),chr(13),'');
  SELECT pg_get_userbyid(proowner) INTO v_dono FROM pg_proc
    WHERE oid = 'public.criar_pedido_com_reserva(uuid,text,jsonb,jsonb)'::regprocedure;
  IF v_dono <> current_user THEN RAISE EXCEPTION 'proprietario da criacao comercial divergente'; END IF;

  v_sql := pg_temp.trocar(v_sql,'  v_kit jsonb;', $a$
  v_kit jsonb;
  v_linha_comercial jsonb;
  v_itens_comerciais jsonb := '[]'::jsonb;
  v_estoque_comercial record;
$a$);
  v_sql := pg_temp.trocar(v_sql,$a$               END AS x
          FROM jsonb_array_elements(v_itens) AS e(valor)$a$,$b$
               END || CASE WHEN nullif(e.valor->>'modalidade','catalogo') IS NOT NULL
                           AND NOT (e.valor ? 'kit_chave')
                         THEN ':' || (e.valor->>'modalidade') ELSE '' END AS x
          FROM jsonb_array_elements(v_itens) AS e(valor)$b$);
  v_sql := pg_temp.trocar(v_sql,$a$               END AS x
          FROM public.pedido_itens i
$a$,$b$
               END || coalesce(':' || i.modalidade_comercial, '') AS x
          FROM public.pedido_itens i
$b$);

  -- A validação ocorre após os bloqueios de todos os produtos da comanda.
  v_inicio := strpos(v_sql,'  IF v_kits <>');
  v_fim := strpos(v_sql,'  IF v_linhas = 0 THEN');
  IF v_inicio <= 0 OR v_fim <= v_inicio THEN RAISE EXCEPTION 'ancora de preco e estoque divergente'; END IF;
  v_sql := substr(v_sql,1,v_inicio-1) || $b$
  IF NOT EXISTS (SELECT FROM public.reserva_proveniencia_config WHERE id AND controlado) THEN
    RETURN jsonb_build_object('status','kit_regime_de_reserva_inativo');
  END IF;

  FOR v_estoque_comercial IN
    WITH demanda AS (
      SELECT (e->>'produto_id')::uuid AS produto_id,(e->>'quantidade')::bigint AS quantidade
        FROM jsonb_array_elements(v_itens) e
       WHERE nullif(btrim(e->>'produto_id'),'') IS NOT NULL
      UNION ALL
      SELECT (c->>'produto_id')::uuid,(c->>'quantidade')::bigint
        FROM jsonb_array_elements(v_itens) e
       CROSS JOIN LATERAL jsonb_array_elements(coalesce(e->'componentes','[]')) c
       WHERE nullif(btrim(e->>'produto_id'),'') IS NULL
    )
    SELECT d.produto_id,sum(d.quantidade) AS quantidade,
           max(p.disponivel) AS disponivel,bool_and(p.liberado) AS liberado
      FROM demanda d LEFT JOIN public.produtos_comerciais_canal(v_canal) p USING (produto_id)
     GROUP BY d.produto_id ORDER BY d.produto_id
  LOOP
    IF v_estoque_comercial.liberado IS DISTINCT FROM true THEN
      RETURN jsonb_build_object('status','produto_indisponivel','produto_id',v_estoque_comercial.produto_id);
    END IF;
    IF v_estoque_comercial.disponivel IS NULL THEN
      RETURN jsonb_build_object('status','estoque_desconhecido','produto_id',v_estoque_comercial.produto_id);
    END IF;
    IF v_estoque_comercial.quantidade > v_estoque_comercial.disponivel THEN
      RETURN jsonb_build_object('status','estoque_insuficiente','produto_id',v_estoque_comercial.produto_id);
    END IF;
  END LOOP;

  FOR v_elem IN SELECT e FROM jsonb_array_elements(v_itens) e LOOP
    v_qtd := (v_elem->>'quantidade')::int;
    IF v_elem ? 'kit_chave' THEN
      v_kit := v_kits->(v_elem->>'kit_chave');
      v_preco := (v_kit->>'preco')::numeric;
      IF v_elem ? 'preco' AND (jsonb_typeof(v_elem->'preco') <> 'number' OR
           round((v_elem->>'preco')::numeric,6) IS DISTINCT FROM round(v_preco,6)) THEN
        RETURN jsonb_build_object('status','preco_comercial_divergente');
      END IF;
    ELSE
      v_linha_comercial := public.resolver_item_comercial(v_elem,v_canal);
      IF v_linha_comercial->>'status' <> 'ok' THEN RETURN v_linha_comercial; END IF;
      v_preco := (v_linha_comercial->>'preco')::numeric;
      v_elem := v_elem || jsonb_build_object('_comercial',v_linha_comercial);
    END IF;
    v_itens_comerciais := v_itens_comerciais || jsonb_build_array(v_elem);
    v_subtotal := v_subtotal + v_preco * v_qtd;
    v_linhas := v_linhas + 1;
  END LOOP;
  v_itens := v_itens_comerciais;

$b$ || substr(v_sql,v_fim);

  v_inicio := strpos(v_sql,'      IF v_pid IS NULL THEN' || chr(10) ||
    '        -- ADAPTACAO CUTOVER 0102: caminho morto');
  v_fim := strpos(v_sql,'    -- Reserva atomica:');
  IF v_inicio <= 0 OR v_fim <= v_inicio THEN RAISE EXCEPTION 'ancora de gravacao comercial divergente'; END IF;
  v_sql := substr(v_sql,1,v_inicio-1) || $b$
      v_linha_comercial := v_elem->'_comercial';
      v_preco := (v_linha_comercial->>'preco')::numeric;
      v_obs_item := btrim(coalesce(v_elem->>'observacao',''));
      v_nome_item := (v_linha_comercial->>'nome') ||
                     CASE WHEN v_obs_item <> '' THEN ' (obs: ' || v_obs_item || ')' ELSE '' END;
      INSERT INTO public.pedido_itens (
        pedido_id,produto_id,nome,preco_unitario,quantidade,modalidade_comercial
      ) VALUES (
        p_id,v_pid,v_nome_item,v_preco,v_qtd,nullif(v_elem->>'modalidade','catalogo')
      ) RETURNING id INTO v_item_id;
      IF v_pid IS NULL THEN
        INSERT INTO public.pedido_item_componentes (pedido_item_id,produto_id,quantidade,tipo_comercial,nome_snapshot)
        SELECT v_item_id,p.id,(c->>'quantidade')::integer,'salgado',p.nome
          FROM jsonb_array_elements(v_elem->'componentes') c
          JOIN public.produtos p ON p.id = (c->>'produto_id')::uuid;
      END IF;
    END LOOP;

$b$ || substr(v_sql,v_fim);
  EXECUTE v_sql;
END;
$$;

COMMIT;
