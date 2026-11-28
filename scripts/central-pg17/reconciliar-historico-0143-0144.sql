-- Reconciliação documentada do histórico das migrations 0143/0144.
-- Preparada em 28/11/2026. NÃO EXECUTADA nesta rodada: depende de autorização
-- expressa e específica do proprietário para alterar supabase_migrations.
-- Destino exclusivo, se autorizado: lflzlcqinarrcgncafol (homologação).
-- As versões abaixo já são as candidatas oficiais, conferidas em
-- scripts/central-pg17/preflight-publicacao-homolog.sql. Nenhuma versão é
-- inventada. Nenhuma DDL é reaplicada: este SQL apenas registra o conteúdo já
-- aplicado por SQL direto em 28/11/2026.
BEGIN;
SET LOCAL lock_timeout = '5s';

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES
  ('20261128071001', 'pdv_retirada_sem_telefone_0143', ARRAY[$rec0143$
-- MINUTA LOCAL — NÃO APLICADA EM HOMOLOGAÇÃO OU PRODUÇÃO.
-- Corrige o regresso do PDV: pedido de retirada com nome e sem telefone era
-- recusado pela RPC atômica com dados_invalidos/campo=telefone (sem telefone válido).
-- Fonte: definição vigente lida via pg_get_functiondef em lflzlcqinarrcgncafol
-- (somente leitura). CREATE OR REPLACE preserva SECURITY DEFINER, search_path
-- e grants existentes; não há UPDATE, backfill ou alteração de histórico.
-- Aplicação depende de autorização expressa, backup recuperável, barreira
-- scripts/ambiente-seguro.mjs e reconciliação documentada do histórico.
--
CREATE OR REPLACE FUNCTION public.criar_pedido_com_reserva(p_id uuid, p_canal text, p_dados jsonb, p_itens jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid            uuid := auth.uid();
  v_dados          jsonb := COALESCE(p_dados, '{}'::jsonb);
  v_itens          jsonb := COALESCE(p_itens, '[]'::jsonb);
  v_canal          text;
  v_elem           jsonb;
  v_ped            record;
  v_prod           record;
  v_cupom          record;
  v_lock_id        uuid;
  v_pid            uuid;
  v_qtd            integer;
  v_linhas         integer := 0;
  v_preco          numeric(10,2);
  v_subtotal       numeric(10,2) := 0;
  v_desc           numeric(10,2) := 0;
  v_taxa           numeric(10,2) := 0;
  v_total          numeric(10,2) := 0;
  v_numero         integer;
  v_n              bigint;
  v_cliente        text;
  v_telefone       text;
  v_endereco       text;
  v_bairro         text;
  v_cidade         text;
  v_cep            text;
  v_complemento    text;
  v_referencia     text;
  v_obs            text;
  v_tipo_imovel    text;
  v_apartamento    text;
  v_bloco          text;
  v_torre          text;
  v_andar          text;
  v_interfone      text;
  v_pode_subir     boolean := false;
  v_cpf            text;
  v_nome_fiscal    text;
  v_origem_cliente text;
  v_tipo_entrega   text;
  v_forma          text;
  v_modalidade     text;
  v_pag_status     text := 'pendente';
  v_pag_em         timestamptz := NULL;
  v_agendado       timestamptz := NULL;
  v_ag_obs         text := '';
  v_tipo_evento    text := '';
  v_campanha       text := '';
  v_lat            double precision := NULL;
  v_lng            double precision := NULL;
  v_cupom_cod      text;
  v_desc_manual    numeric(10,2) := 0;
  v_loja_end       text;
  v_loja_bai       text;
  v_loja_cid       text;
  v_taxa_txt       text;
  v_nome_item      text;
  v_obs_item       text;
  v_comp           jsonb;
  v_comp_pid       uuid;
  v_comp_qtd       integer;
  v_comp_soma      integer;
  v_comp_n         integer;
  v_comp_cat       uuid;
  v_comp_ids       uuid[];
  v_cat            record;
  v_item_id        uuid;
  v_res            jsonb;
  v_detail         text;
  v_req_fp         text[];
  v_db_fp          text[];
  v_motivo_hist    text;
  v_cob            jsonb;
  -- 0103: entrega por km
  v_dist_km        numeric(8,2);
  v_linha_km       numeric(8,2);
  v_vpk            numeric(6,2);
  v_fonte          text;
  v_entrega_gratis boolean := false;
  v_uf             text;
  v_place_id       text;
  v_ajuste         jsonb;
  v_aj_taxa        numeric(10,2);
  v_aj_motivo      text;
  v_snapshot       jsonb;
  v_cfg_ent        public.config_entrega%ROWTYPE;
BEGIN
  --------------------------------------------------------------------------
  -- 1.1 Autenticacao, canal e autorizacao (sempre no banco)
  --------------------------------------------------------------------------
  IF p_id IS NULL THEN
    RETURN jsonb_build_object('status', 'entrada_invalida', 'motivo', 'p_id');
  END IF;
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'permissao_negada', 'motivo', 'sem_sessao');
  END IF;

  v_canal := lower(btrim(COALESCE(p_canal, '')));
  IF v_canal NOT IN ('checkout', 'pdv', 'atendente') THEN
    RETURN jsonb_build_object('status', 'canal_invalido');
  END IF;

  -- O parametro de canal NUNCA concede privilegio: ele apenas EXIGE papel.
  -- Um cliente comum so pode usar 'checkout'. Staff pode usar qualquer canal.
  IF v_canal IN ('pdv', 'atendente')
     AND NOT (public.has_role(v_uid, 'admin'::public.app_role)
              OR public.has_role(v_uid, 'atendente'::public.app_role)) THEN
    RETURN jsonb_build_object('status', 'permissao_negada', 'motivo', 'canal_staff');
  END IF;

  IF jsonb_typeof(v_dados) <> 'object' THEN
    RETURN jsonb_build_object('status', 'entrada_invalida', 'motivo', 'p_dados');
  END IF;
  IF jsonb_typeof(v_itens) <> 'array' THEN
    RETURN jsonb_build_object('status', 'entrada_invalida', 'motivo', 'p_itens');
  END IF;
  IF jsonb_array_length(v_itens) = 0 THEN
    RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'vazio');
  END IF;

  --------------------------------------------------------------------------
  -- 1.2 Serializacao por id (mesma chave) e verificacao de idempotencia
  --------------------------------------------------------------------------
  PERFORM pg_advisory_xact_lock(hashtext('criar_pedido_com_reserva:' || p_id::text));

  SELECT * INTO v_ped FROM public.pedidos WHERE id = p_id;
  IF FOUND THEN
    -- Autorizacao: somente o dono (cliente ou operador que criou) pode repetir.
    IF v_ped.user_id IS DISTINCT FROM v_uid THEN
      RETURN jsonb_build_object('status', 'pedido_de_outro_usuario');
    END IF;

    -- Canal original registrado no historico de criacao.
    SELECT motivo INTO v_motivo_hist
      FROM public.pedido_status_historico
     WHERE pedido_id = p_id AND de_status IS NULL AND para_status = 'recebido'
     ORDER BY created_at ASC, id ASC
     LIMIT 1;
    IF v_motivo_hist IS DISTINCT FROM ('criacao_atomica:' || v_canal) THEN
      RETURN jsonb_build_object('status', 'idempotencia_divergente', 'motivo', 'canal');
    END IF;

    -- Correspondencia dos itens (produto + quantidade; combo pela composicao
    -- estruturada, com fallback para montagem textual legada).
    SELECT array_agg(x ORDER BY x) INTO v_req_fp
      FROM (
        SELECT CASE
                 WHEN NULLIF(btrim(e.valor->>'produto_id'), '') IS NULL
                   THEN CASE
                          WHEN jsonb_typeof(e.valor->'componentes') = 'array'
                           AND jsonb_array_length(e.valor->'componentes') > 0
                            THEN 'C:' || COALESCE((
                              SELECT string_agg(
                                       lower(btrim(c.valor->>'produto_id')) || ':' ||
                                       COALESCE(NULLIF(regexp_replace(c.valor->>'quantidade', '[^0-9]', '', 'g'), ''), '0'),
                                       ',' ORDER BY lower(btrim(c.valor->>'produto_id'))
                                     )
                                FROM jsonb_array_elements(e.valor->'componentes') AS c(valor)
                            ), '') || ':' ||
                            (CASE WHEN (e.valor->>'quantidade') ~ '^[0-9]{1,9}$'
                                  THEN (e.valor->>'quantidade')::int ELSE 0 END)::text
                          ELSE 'M:' || COALESCE(btrim(e.valor->>'nome'), '') || ':' ||
                               (CASE WHEN (e.valor->>'quantidade') ~ '^[0-9]{1,9}$'
                                     THEN (e.valor->>'quantidade')::int ELSE 0 END)::text
                        END
                 ELSE 'P:' || lower(btrim(e.valor->>'produto_id')) || ':' ||
                        (CASE WHEN (e.valor->>'quantidade') ~ '^[0-9]{1,9}$'
                              THEN (e.valor->>'quantidade')::int ELSE 0 END)::text
               END AS x
          FROM jsonb_array_elements(v_itens) AS e(valor)
      ) s;

    SELECT array_agg(x ORDER BY x) INTO v_db_fp
      FROM (
        SELECT CASE
                 WHEN i.produto_id IS NULL
                   THEN CASE
                          WHEN EXISTS (
                            SELECT 1 FROM public.pedido_item_componentes c
                             WHERE c.pedido_item_id = i.id
                          )
                            THEN 'C:' || COALESCE((
                              SELECT string_agg(
                                       lower(c.produto_id::text) || ':' || c.quantidade::text,
                                       ',' ORDER BY lower(c.produto_id::text)
                                     )
                                FROM public.pedido_item_componentes c
                               WHERE c.pedido_item_id = i.id
                            ), '') || ':' || i.quantidade::text
                          ELSE 'M:' || i.nome || ':' || i.quantidade::text
                        END
                 ELSE 'P:' || lower(i.produto_id::text) || ':' || i.quantidade::text
               END AS x
          FROM public.pedido_itens i
         WHERE i.pedido_id = p_id
      ) s;

    IF v_req_fp IS DISTINCT FROM v_db_fp THEN
      RETURN jsonb_build_object('status', 'idempotencia_divergente', 'motivo', 'itens');
    END IF;

    -- Correspondencia dos dados principais da solicitacao original.
    IF v_ped.cliente_nome IS DISTINCT FROM btrim(v_dados->>'cliente_nome')
       OR v_ped.telefone IS DISTINCT FROM btrim(v_dados->>'telefone')
       OR v_ped.tipo_entrega IS DISTINCT FROM lower(btrim(COALESCE(v_dados->>'tipo_entrega', '')))
       OR v_ped.forma_pagamento::text IS DISTINCT FROM lower(btrim(COALESCE(v_dados->>'forma_pagamento', '')))
       OR v_ped.cupom IS DISTINCT FROM NULLIF(upper(btrim(COALESCE(v_dados->>'cupom', ''))), '')
       OR v_ped.agendado_para IS DISTINCT FROM
            (CASE WHEN jsonb_typeof(v_dados->'agendado_para') = 'string'
                   AND btrim(COALESCE(v_dados->>'agendado_para', '')) <> ''
                  THEN (v_dados->>'agendado_para')::timestamptz
                  ELSE NULL END)
    THEN
      RETURN jsonb_build_object('status', 'idempotencia_divergente', 'motivo', 'dados');
    END IF;

    -- Reservas obrigatorias: leitura pura (nao reserva nem baixa de novo).
    v_cob := public.pedido_cobertura_reserva(p_id);
    IF COALESCE(v_cob->>'status', '') = 'coberto' THEN
      SELECT COALESCE(SUM(i.preco_unitario * i.quantidade), 0), count(*)
        INTO v_subtotal, v_n
        FROM public.pedido_itens i
       WHERE i.pedido_id = p_id;
      IF v_n = 0
         OR abs(v_subtotal - v_ped.subtotal) > 0.005
         OR v_ped.desconto < 0
         OR v_ped.desconto > v_ped.subtotal
         OR abs(v_ped.total - GREATEST(v_ped.subtotal + v_ped.taxa_entrega - v_ped.desconto, 0)) > 0.005
      THEN
        RETURN jsonb_build_object('status', 'inconsistencia_financeira');
      END IF;
      RETURN jsonb_build_object(
        'status', 'ja_criado',
        'pedido_id', p_id,
        'numero', v_ped.numero,
        'total', v_ped.total,
        'cobertura', v_cob
      );
    END IF;
    IF COALESCE(v_cob->>'status', '') = 'sem_reserva' THEN
      RETURN jsonb_build_object(
        'status', 'reservas_ausentes',
        'pedido_id', p_id,
        'numero', v_ped.numero,
        'cobertura', v_cob
      );
    END IF;
    RETURN jsonb_build_object(
      'status', 'reconciliacao_pendente',
      'pedido_id', p_id,
      'numero', v_ped.numero,
      'cobertura', v_cob
    );
  END IF;

  --------------------------------------------------------------------------
  -- 1.3 Dependencia da reserva atomica (checada ANTES de qualquer escrita)
  --------------------------------------------------------------------------
  IF to_regprocedure('public.reservar_pedido_atomico(uuid)') IS NULL THEN
    RETURN jsonb_build_object(
      'status', 'dependencia_ausente',
      'dependencia', 'public.reservar_pedido_atomico(uuid)'
    );
  END IF;

  --------------------------------------------------------------------------
  -- 1.4 Validacao dos dados nao financeiros
  --------------------------------------------------------------------------
  v_cliente := btrim(COALESCE(v_dados->>'cliente_nome', ''));
  IF length(v_cliente) NOT BETWEEN 2 AND 120 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'cliente_nome');
  END IF;

  v_telefone := btrim(COALESCE(v_dados->>'telefone', ''));
  v_tipo_entrega := lower(btrim(COALESCE(v_dados->>'tipo_entrega', '')));
  IF v_tipo_entrega NOT IN ('entrega', 'retirada') THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'tipo_entrega');
  END IF;
  -- PDV/Balcão: retirada pode ser registrada sem telefone (comportamento
  -- aprovado do fluxo legado). Qualquer telefone informado continua sujeito
  -- à regra de 10 a 13 dígitos. Demais canais e entregas seguem obrigatórios.
  IF v_telefone <> '' THEN
    IF length(regexp_replace(v_telefone, '\D', '', 'g')) NOT BETWEEN 10 AND 13 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'telefone');
    END IF;
  ELSIF NOT (v_canal = 'pdv' AND v_tipo_entrega = 'retirada') THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'telefone');
  END IF;

  v_forma := lower(btrim(COALESCE(v_dados->>'forma_pagamento', '')));
  IF v_forma NOT IN ('pix', 'dinheiro', 'credito', 'debito') THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'forma_pagamento');
  END IF;

  v_cep := regexp_replace(COALESCE(v_dados->>'cep', ''), '\D', '', 'g');
  IF v_cep = '' THEN
    v_cep := NULL;
  ELSIF length(v_cep) <> 8 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'cep');
  END IF;

  v_cpf := regexp_replace(COALESCE(v_dados->>'cpf_cnpj', ''), '\D', '', 'g');
  IF v_cpf = '' THEN
    v_cpf := NULL;
  ELSIF length(v_cpf) NOT IN (11, 14) THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'cpf_cnpj');
  END IF;

  v_complemento := btrim(COALESCE(v_dados->>'complemento', ''));
  v_referencia  := btrim(COALESCE(v_dados->>'referencia', ''));
  v_obs         := btrim(COALESCE(v_dados->>'observacoes', ''));
  IF length(v_complemento) > 200 OR length(v_referencia) > 200 OR length(v_obs) > 1000 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'texto_longo');
  END IF;

  v_tipo_imovel := NULLIF(lower(btrim(COALESCE(v_dados->>'tipo_imovel', ''))), '');
  IF v_tipo_imovel IS NOT NULL AND v_tipo_imovel NOT IN ('casa', 'apartamento') THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'tipo_imovel');
  END IF;

  v_apartamento := NULLIF(btrim(COALESCE(v_dados->>'apartamento', '')), '');
  v_bloco       := NULLIF(btrim(COALESCE(v_dados->>'bloco', '')), '');
  v_torre       := NULLIF(btrim(COALESCE(v_dados->>'torre', '')), '');
  v_andar       := NULLIF(btrim(COALESCE(v_dados->>'andar', '')), '');
  v_interfone   := NULLIF(btrim(COALESCE(v_dados->>'interfone', '')), '');
  IF COALESCE(length(v_apartamento), 0) > 50
     OR COALESCE(length(v_bloco), 0) > 50
     OR COALESCE(length(v_torre), 0) > 50
     OR COALESCE(length(v_andar), 0) > 50
     OR COALESCE(length(v_interfone), 0) > 50 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'endereco_estruturado');
  END IF;

  IF jsonb_typeof(v_dados->'pode_subir') = 'boolean' THEN
    v_pode_subir := (v_dados->>'pode_subir')::boolean;
  END IF;

  v_nome_fiscal    := NULLIF(btrim(COALESCE(v_dados->>'nome_fiscal', '')), '');
  v_origem_cliente := NULLIF(btrim(COALESCE(v_dados->>'origem_cliente', '')), '');
  IF COALESCE(length(v_nome_fiscal), 0) > 120 OR COALESCE(length(v_origem_cliente), 0) > 120 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'texto_longo');
  END IF;

  v_tipo_evento := btrim(COALESCE(v_dados->>'tipo_evento', ''));
  v_campanha    := btrim(COALESCE(v_dados->>'campanha_origem', ''));
  IF length(v_tipo_evento) > 80 OR length(v_campanha) > 80 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'texto_longo');
  END IF;

  v_ag_obs := btrim(COALESCE(v_dados->>'agendamento_obs', ''));
  IF length(v_ag_obs) > 200 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'agendamento_obs');
  END IF;

  IF jsonb_typeof(v_dados->'agendado_para') = 'string'
     AND btrim(COALESCE(v_dados->>'agendado_para', '')) <> '' THEN
    BEGIN
      v_agendado := (v_dados->>'agendado_para')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'agendado_para');
    END;
    IF v_agendado <= now() THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'agendado_para');
    END IF;
  END IF;

  IF jsonb_typeof(v_dados->'destino_lat') = 'number' THEN
    v_lat := (v_dados->>'destino_lat')::double precision;
    IF v_lat NOT BETWEEN -90 AND 90 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'destino_lat');
    END IF;
  END IF;
  IF jsonb_typeof(v_dados->'destino_lng') = 'number' THEN
    v_lng := (v_dados->>'destino_lng')::double precision;
    IF v_lng NOT BETWEEN -180 AND 180 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'destino_lng');
    END IF;
  END IF;

  -- 0103: estado e place_id do endereco (precisao do geocoding)
  v_uf := NULLIF(btrim(COALESCE(v_dados->>'endereco_estado', '')), '');
  IF COALESCE(length(v_uf), 0) > 40 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'endereco_estado');
  END IF;
  v_place_id := NULLIF(btrim(COALESCE(v_dados->>'endereco_place_id', '')), '');
  IF COALESCE(length(v_place_id), 0) > 200 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'endereco_place_id');
  END IF;

  --------------------------------------------------------------------------
  -- 1.5 Endereco e taxa de entrega (fonte confiavel: o SERVIDOR calcula)
  --------------------------------------------------------------------------
  -- Regime 0103: quando existe config_entrega com origem georreferenciada,
  -- a taxa e DISTANCIA x VALOR_POR_KM (com regras de minima/fora da area),
  -- calculada AQUI. A distancia de rota enviada pelo cliente e aceita apenas
  -- se for coerente com a linha reta origem->destino (0.9x..3x); caso
  -- contrario o servidor usa a linha reta (nunca a taxa anterior, nunca a
  -- taxa do navegador). Sem origem configurada: comportamento legado
  -- (loja_config.taxa_entrega ou R$ 6). RETIRADA usa taxa 0.
  SELECT NULLIF(btrim(lc.endereco), ''),
         NULLIF(btrim(lc.bairro), ''),
         NULLIF(btrim(lc.cidade), ''),
         (to_jsonb(lc)->>'taxa_entrega')
    INTO v_loja_end, v_loja_bai, v_loja_cid, v_taxa_txt
    FROM public.loja_config lc
   WHERE lc.id = true;

  IF v_tipo_entrega = 'entrega' THEN
    v_endereco := btrim(COALESCE(v_dados->>'endereco', ''));
    v_bairro   := btrim(COALESCE(v_dados->>'bairro', ''));
    v_cidade   := btrim(COALESCE(v_dados->>'cidade', ''));
    IF length(v_endereco) NOT BETWEEN 5 AND 300 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'endereco');
    END IF;
    IF length(v_bairro) NOT BETWEEN 2 AND 100 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'bairro');
    END IF;
    IF length(v_cidade) NOT BETWEEN 2 AND 100 THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'cidade');
    END IF;
    -- Mesma regra do trigger 0045/0047. Validar aqui evita que o trigger
    -- transforme um erro de preenchimento em 'erro_interno' (P0001) e
    -- devolve o campo culpado sem escrever pedido/reserva.
    IF v_tipo_imovel = 'apartamento' AND v_apartamento IS NULL THEN
      RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'apartamento');
    END IF;

    SELECT * INTO v_cfg_ent FROM public.config_entrega WHERE id = true;

    IF v_cfg_ent.id IS NOT NULL AND NOT v_cfg_ent.aceitar_entregas THEN
      RETURN jsonb_build_object('status', 'entregas_desativadas');
    END IF;

    -- Distancia de rota enviada pelo cliente (opcional; validada abaixo).
    v_dist_km := NULL;
    IF jsonb_typeof(v_dados->'distancia_km') = 'number' THEN
      BEGIN
        v_dist_km := round((v_dados->>'distancia_km')::numeric, 2);
      EXCEPTION WHEN OTHERS THEN
        v_dist_km := NULL;
      END;
      IF v_dist_km <= 0 OR v_dist_km > 500 THEN
        v_dist_km := NULL;
      END IF;
    END IF;

    -- Linha reta origem->destino (so quando a origem esta configurada).
    v_linha_km := NULL;
    IF v_cfg_ent.id IS NOT NULL
       AND v_cfg_ent.origem_lat IS NOT NULL AND v_cfg_ent.origem_lng IS NOT NULL
       AND v_lat IS NOT NULL AND v_lng IS NOT NULL THEN
      v_linha_km := round(public.distancia_linha_reta_km(
        v_cfg_ent.origem_lat, v_cfg_ent.origem_lng, v_lat, v_lng), 2);
    END IF;

    IF v_cfg_ent.id IS NOT NULL AND v_cfg_ent.origem_lat IS NOT NULL
       AND v_cfg_ent.origem_lng IS NOT NULL THEN
      -- Regime por km ativo: coordenada final do destino e OBRIGATORIA.
      IF v_lat IS NULL OR v_lng IS NULL THEN
        RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'destino_lat',
          'motivo', 'entrega_sem_coordenada');
      END IF;
      IF v_dist_km IS NULL OR v_dist_km < v_linha_km * 0.9 OR v_dist_km > v_linha_km * 3 THEN
        v_dist_km := v_linha_km;
        v_fonte := 'linha_reta';
      ELSE
        v_fonte := 'rota';
      END IF;
      IF v_cfg_ent.distancia_max_ativa AND v_cfg_ent.distancia_max_km > 0
         AND v_dist_km > v_cfg_ent.distancia_max_km THEN
        RETURN jsonb_build_object('status', 'fora_da_area',
          'distancia_km', v_dist_km, 'maximo_km', v_cfg_ent.distancia_max_km);
      END IF;
      v_vpk := round(v_cfg_ent.valor_por_km, 2);
      v_taxa := round(v_dist_km * v_cfg_ent.valor_por_km, 2);
      IF v_cfg_ent.taxa_minima_ativa AND v_cfg_ent.taxa_minima > 0 THEN
        v_taxa := GREATEST(v_taxa, round(v_cfg_ent.taxa_minima, 2));
      END IF;
    ELSE
      -- Legado: config server-side; default preserva o comportamento atual (R$ 6).
      v_taxa := CASE
                  WHEN v_taxa_txt IS NOT NULL
                       AND btrim(v_taxa_txt) <> ''
                       AND btrim(v_taxa_txt) ~ '^[0-9]+(\.[0-9]{1,2})?$'
                    THEN round(btrim(v_taxa_txt)::numeric, 2)
                  ELSE 6
                END;
    END IF;
  ELSE
    v_endereco := btrim(COALESCE(v_dados->>'endereco', ''));
    IF v_endereco = '' THEN
      v_endereco := COALESCE(v_loja_end, 'Retirada na loja');
    END IF;
    v_bairro := COALESCE(NULLIF(btrim(COALESCE(v_dados->>'bairro', '')), ''), v_loja_bai, '');
    v_cidade := COALESCE(NULLIF(btrim(COALESCE(v_dados->>'cidade', '')), ''), v_loja_cid, '');
    v_taxa := 0;
  END IF;

  --------------------------------------------------------------------------
  -- 1.6 Itens: validacao de UUID/quantidade, bloqueio de produtos e precos
  --------------------------------------------------------------------------
  -- 1.6.1 Formato dos identificadores (evita cast invalido mais adiante).
  FOR v_elem IN SELECT e.valor FROM jsonb_array_elements(v_itens) AS e(valor) LOOP
    IF NULLIF(btrim(v_elem->>'produto_id'), '') IS NOT NULL
       AND btrim(v_elem->>'produto_id') !~*
           '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'produto_id');
    END IF;
    IF (v_elem->>'quantidade') IS NULL
       OR (v_elem->>'quantidade') !~ '^[0-9]{1,9}$' THEN
      RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'quantidade');
    END IF;

    -- Combo/montagem: a composicao e uma lista de produto + quantidade.
    IF NULLIF(btrim(v_elem->>'produto_id'), '') IS NULL THEN
      IF v_elem ? 'componentes'
         AND jsonb_typeof(v_elem->'componentes') IS DISTINCT FROM 'array' THEN
        RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'componentes');
      END IF;
      IF jsonb_typeof(v_elem->'componentes') = 'array' THEN
        FOR v_comp IN SELECT c.valor FROM jsonb_array_elements(v_elem->'componentes') AS c(valor) LOOP
          IF NULLIF(btrim(v_comp->>'produto_id'), '') IS NULL
             OR btrim(v_comp->>'produto_id') !~*
                '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'componente_produto_id');
          END IF;
          IF (v_comp->>'quantidade') IS NULL
             OR (v_comp->>'quantidade') !~ '^[0-9]{1,9}$'
             OR (v_comp->>'quantidade')::int <= 0 THEN
            RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'componente_quantidade');
          END IF;
        END LOOP;
      END IF;
    ELSIF jsonb_typeof(v_elem->'componentes') = 'array'
          AND jsonb_array_length(v_elem->'componentes') > 0 THEN
      -- Item de catalogo normal nao aceita composicao (evita debito duplo).
      RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'componentes_em_produto');
    END IF;
  END LOOP;

  -- 1.6.2 Bloqueio deterministico dos produtos (L2 antes de criar o pedido;
  -- o pedido novo ainda nao e visivel a outras transacoes, entao nao ha
  -- inversao perigosa em relacao a L1). Inclui os componentes do combo.
  FOR v_pid IN
    SELECT DISTINCT pid
      FROM (
        SELECT (e.valor->>'produto_id')::uuid AS pid
          FROM jsonb_array_elements(v_itens) AS e(valor)
         WHERE NULLIF(btrim(e.valor->>'produto_id'), '') IS NOT NULL
        UNION
        SELECT (c.valor->>'produto_id')::uuid AS pid
          FROM jsonb_array_elements(v_itens) AS e(valor)
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(e.valor->'componentes') = 'array'
                 THEN e.valor->'componentes'
                 ELSE '[]'::jsonb END
          ) AS c(valor)
         WHERE NULLIF(btrim(e.valor->>'produto_id'), '') IS NULL
      ) s
     ORDER BY pid
  LOOP
    SELECT p.id INTO v_lock_id FROM public.produtos p WHERE p.id = v_pid FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'produto_inexistente', 'produto_id', v_pid);
    END IF;
  END LOOP;

  -- 1.6.3 Subtotal e regras comerciais. Combo (produto_id NULL) e aceito
  -- SOMENTE com composicao estruturada e preco de categoria configurado no
  -- banco. A soma dos componentes deve ser exatamente a quantidade do combo.
  FOR v_elem IN SELECT e.valor FROM jsonb_array_elements(v_itens) AS e(valor) LOOP
    v_qtd := (v_elem->>'quantidade')::int;
    v_pid := NULLIF(btrim(v_elem->>'produto_id'), '')::uuid;
    IF v_pid IS NULL THEN
      -- ADAPTACAO CUTOVER 0102: montagem (item sem produto_id) falha fechado.
      -- Motivo: categorias.combo_preco_unit NAO existe neste banco
      -- (projeto de producao) e nao ha produtos de montagem modelados
      -- (pedido_itens.produto_id IS NULL = 0 linhas; pedido_item_componentes
      -- vazia). Nesta versao NENHUM item sem produto e aceito: nada e criado,
      -- a transacao termina limpa e sem debito. A UI (checkout de corte) nunca
      -- envia item sem produto_id. Modelo de montagem deve ser revalidado e
      -- schema migrado antes de reabrir este caminho.
      RETURN jsonb_build_object(
        'status', 'montagem_sem_modelagem',
        'item', COALESCE(NULLIF(btrim(v_elem->>'nome'), ''), '(sem nome)')
      );
    END IF;

    SELECT p.nome, p.preco, p.preco_promocional, p.disponivel, p.estoque,
           p.tipo_venda::text
      INTO v_prod
      FROM public.produtos p
     WHERE p.id = v_pid;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'produto_inexistente', 'produto_id', v_pid);
    END IF;
    IF NOT v_prod.disponivel THEN
      RETURN jsonb_build_object('status', 'produto_indisponivel', 'produto_id', v_pid);
    END IF;
    IF COALESCE(v_prod.tipo_venda, 'combo_50') = 'combo_50'
       AND (v_qtd < 50 OR v_qtd % 50 <> 0) THEN
      RETURN jsonb_build_object(
        'status', 'regra_combo',
        'produto_id', v_pid,
        'quantidade', v_qtd,
        'minimo', 50,
        'passo', 50
      );
    END IF;

    v_preco := COALESCE(v_prod.preco_promocional, v_prod.preco);
    v_subtotal := v_subtotal + (v_preco * v_qtd);
    v_linhas := v_linhas + 1;
  END LOOP;

  IF v_linhas = 0 THEN
    RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'sem_itens');
  END IF;
  v_subtotal := round(v_subtotal, 2);

  -- 0103: entrega gratis acima de X (regra da config, avaliada com o
  -- subtotal REAL calculado no servidor; nunca no navegador).
  IF v_cfg_ent.id IS NOT NULL AND v_cfg_ent.gratis_ativa AND v_cfg_ent.gratis_acima > 0
     AND v_taxa > 0 AND v_subtotal >= round(v_cfg_ent.gratis_acima, 2) THEN
    v_entrega_gratis := true;
    v_taxa := 0;
  END IF;

  --------------------------------------------------------------------------
  -- 1.7 Cupom (revalidado no servidor; lock seraliza usos concorrentes)
  --------------------------------------------------------------------------
  v_cupom_cod := NULLIF(upper(btrim(COALESCE(v_dados->>'cupom', ''))), '');
  IF v_cupom_cod IS NOT NULL THEN
    SELECT * INTO v_cupom
      FROM public.cupons
     WHERE codigo = v_cupom_cod
     FOR UPDATE;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'nao_encontrado');
    END IF;
    IF NOT v_cupom.ativo THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'inativo');
    END IF;
    IF v_cupom.validade_ini IS NOT NULL AND v_cupom.validade_ini > now() THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'validade');
    END IF;
    IF v_cupom.validade_fim IS NOT NULL AND v_cupom.validade_fim < now() THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'validade');
    END IF;
    IF btrim(COALESCE(v_cupom.cliente_telefone, '')) <> ''
       AND regexp_replace(v_cupom.cliente_telefone, '\D', '', 'g')
           <> regexp_replace(v_telefone, '\D', '', 'g') THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'cliente');
    END IF;
    IF v_cupom.minimo > 0 AND v_subtotal < v_cupom.minimo THEN
      RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'minimo');
    END IF;
    IF v_cupom.produtos_ids IS NOT NULL
       AND jsonb_typeof(v_cupom.produtos_ids) = 'array' THEN
      IF jsonb_array_length(v_cupom.produtos_ids) > 0 THEN
        IF NOT EXISTS (
          SELECT 1
            FROM jsonb_array_elements(v_itens) AS e(valor)
           WHERE NULLIF(btrim(e.valor->>'produto_id'), '') IS NOT NULL
             AND btrim(e.valor->>'produto_id') IN (
               SELECT jsonb_array_elements_text(v_cupom.produtos_ids)
             )
        ) THEN
          RETURN jsonb_build_object('status', 'cupom_invalido', 'motivo', 'produtos');
        END IF;
      END IF;
    END IF;
    IF v_cupom.max_usos > 0 THEN
      SELECT count(*) INTO v_n
        FROM public.pedidos p
       WHERE p.cupom = v_cupom_cod AND p.status <> 'cancelado';
      IF v_n >= v_cupom.max_usos THEN
        RETURN jsonb_build_object('status', 'cupom_esgotado', 'max_usos', v_cupom.max_usos);
      END IF;
    END IF;

    IF v_cupom.tipo = 'percentual' THEN
      v_desc := v_subtotal * v_cupom.valor / 100;
    ELSE
      v_desc := v_cupom.valor;
    END IF;
    v_desc := round(GREATEST(0, LEAST(v_desc, v_subtotal)), 2);
  END IF;

  --------------------------------------------------------------------------
  -- 1.7b Desconto manual e ajuste manual da taxa (so staff autorizado)
  --------------------------------------------------------------------------
  -- NUNCA confiar cegamente no navegador: o desconto manual so e aceito quando
  -- o canal e staff (pdv/atendente) E o papel e admin|atendente. O valor vem de
  -- p_dados.desconto_manual (numerico >= 0); e somado ao desconto de cupom e
  -- limitado ao subtotal (total nunca negativo). Nao ha limite percentual
  -- inventado ÔÇö o limite e o proprio subtotal.
  IF v_canal IN ('pdv', 'atendente')
     AND (public.has_role(v_uid, 'admin'::public.app_role)
          OR public.has_role(v_uid, 'atendente'::public.app_role))
     AND jsonb_typeof(v_dados->'desconto_manual') = 'number'
     AND (v_dados->>'desconto_manual')::numeric >= 0 THEN
    v_desc_manual := round((v_dados->>'desconto_manual')::numeric, 2);
  END IF;
  v_desc := round(GREATEST(0, LEAST(v_desc + v_desc_manual, v_subtotal)), 2);

  -- 0103: ajuste manual da TAXA DE ENTREGA ÔÇö somente canal staff, papel
  -- autorizado e config.ajuste_manual = true. Sempre grata auditoria:
  -- taxa calculada, taxa final, usuario e momento. Taxa zerada exige motivo.
  IF v_canal IN ('pdv', 'atendente')
     AND (public.has_role(v_uid, 'admin'::public.app_role)
          OR public.has_role(v_uid, 'atendente'::public.app_role))
     AND v_cfg_ent.id IS NOT NULL AND v_cfg_ent.ajuste_manual
     AND jsonb_typeof(v_dados->'entrega_ajuste') = 'object' THEN
    v_aj_taxa := NULL;
    v_aj_motivo := NULL;
    IF jsonb_typeof(v_dados->'entrega_ajuste'->'taxa_final') = 'number' THEN
      BEGIN
        v_aj_taxa := round((v_dados->'entrega_ajuste'->>'taxa_final')::numeric, 2);
      EXCEPTION WHEN OTHERS THEN
        v_aj_taxa := NULL;
      END;
    END IF;
    v_aj_motivo := NULLIF(btrim(COALESCE(v_dados->'entrega_ajuste'->>'motivo', '')), '');
    IF v_aj_taxa IS NOT NULL AND v_aj_taxa >= 0 AND v_aj_taxa <> v_taxa THEN
      IF v_aj_taxa = 0 AND v_aj_motivo IS NULL THEN
        RETURN jsonb_build_object('status', 'dados_invalidos', 'campo', 'entrega_ajuste',
          'motivo', 'taxa_zero_sem_motivo');
      END IF;
      v_ajuste := jsonb_build_object(
        'taxa_calculada', v_taxa,
        'taxa_final', v_aj_taxa,
        'motivo', v_aj_motivo,
        'usuario_id', v_uid,
        'em', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      );
      v_taxa := v_aj_taxa;
    END IF;
  END IF;

  -- 0103: snapshot da tarifa no pedido (pedido antigo nao muda quando a
  -- config mudar amanha).
  IF v_cfg_ent.id IS NOT NULL AND v_fonte IS NOT NULL THEN
    v_snapshot := jsonb_build_object(
      'modo', 'por_km',
      'distancia_km', v_dist_km,
      'valor_por_km', v_vpk,
      'fonte', v_fonte,
      'taxa_minima_ativa', v_cfg_ent.taxa_minima_ativa,
      'distancia_max_ativa', v_cfg_ent.distancia_max_ativa,
      'entrega_gratis', v_entrega_gratis,
      'config_em', v_cfg_ent.atualizado_em
    );
  ELSIF v_cfg_ent.id IS NOT NULL THEN
    v_snapshot := jsonb_build_object('modo', 'legado', 'config_em', v_cfg_ent.atualizado_em);
  ELSE
    v_snapshot := jsonb_build_object('modo', 'legado');
  END IF;

  --------------------------------------------------------------------------
  -- 1.8 Pagamento (derivado no servidor; nunca lido do navegador)
  --------------------------------------------------------------------------
  -- Regra 0063: na_entrega somente para entrega + dinheiro.
  v_modalidade := CASE
                    WHEN v_tipo_entrega = 'entrega' AND v_forma = 'dinheiro'
                      THEN 'na_entrega'
                    ELSE 'online'
                  END;

  -- PDV com pagamento imediato fora do Pix pode nascer pago. Pix permanece
  -- pendente ate o webhook. Checkout/atendimento sempre nascem pendentes.
  IF v_canal = 'pdv' AND v_forma <> 'pix'
     AND jsonb_typeof(v_dados->'pagamento_imediato') = 'boolean' THEN
    IF (v_dados->>'pagamento_imediato')::boolean THEN
      v_pag_status := 'pago';
      v_pag_em := now();
    END IF;
  END IF;

  v_total := round(GREATEST(v_subtotal + v_taxa - v_desc, 0), 2);

  --------------------------------------------------------------------------
  -- 1.9 Escrita + reserva + historico no MESMO bloco interno
  --------------------------------------------------------------------------
  BEGIN
    INSERT INTO public.pedidos (
      id, user_id, cliente_nome, telefone, endereco, bairro, cidade, cep,
      complemento, referencia, observacoes,
      tipo_imovel, apartamento, bloco, torre, andar, interfone, pode_subir,
      cpf_cnpj, nome_fiscal, origem_cliente,
      tipo_entrega, forma_pagamento, pagamento_modalidade,
      pagamento_status, pagamento_em,
      subtotal, taxa_entrega, desconto, total, cupom,
      destino_lat, destino_lng, agendado_para, agendamento_obs,
      tipo_evento, campanha_origem,
      distancia_km, valor_por_km_aplicado, entrega_snapshot, entrega_ajuste,
      endereco_estado, endereco_place_id
    ) VALUES (
      p_id, v_uid, v_cliente, v_telefone, v_endereco, v_bairro, v_cidade, v_cep,
      v_complemento, v_referencia, v_obs,
      v_tipo_imovel, v_apartamento, v_bloco, v_torre, v_andar, v_interfone,
      v_pode_subir,
      v_cpf, v_nome_fiscal, v_origem_cliente,
      v_tipo_entrega, v_forma::public.pagamento, v_modalidade,
      v_pag_status, v_pag_em,
      v_subtotal, v_taxa, v_desc, v_total, v_cupom_cod,
      v_lat, v_lng, v_agendado, v_ag_obs,
      v_tipo_evento, v_campanha,
      v_dist_km, v_vpk, v_snapshot, v_ajuste,
      v_uf, v_place_id
    )
    RETURNING numero INTO v_numero;

    -- Nome vem do catalogo (fonte confiavel); observacao do item e opcional.
    FOR v_elem IN SELECT e.valor FROM jsonb_array_elements(v_itens) AS e(valor) LOOP
      v_qtd := (v_elem->>'quantidade')::int;
      v_pid := NULLIF(btrim(v_elem->>'produto_id'), '')::uuid;

      IF v_pid IS NULL THEN
        -- ADAPTACAO CUTOVER 0102: caminho morto (inacessivel) ÔÇö a validacao
        -- acima REJEITA todo item sem produto_id (montagem_sem_modelagem).
        -- Mantido apenas como cinto de seguranca: nunca deve executar.
        RAISE EXCEPTION USING
          ERRCODE = 'P0095',
          MESSAGE = 'montagem_sem_modelagem',
          DETAIL  = '{"status":"montagem_sem_modelagem"}';
      END IF;

      SELECT p.nome, p.preco, p.preco_promocional
        INTO v_prod
        FROM public.produtos p
       WHERE p.id = v_pid;

      v_preco := COALESCE(v_prod.preco_promocional, v_prod.preco);
      v_obs_item := btrim(COALESCE(v_elem->>'observacao', ''));
      v_nome_item := v_prod.nome ||
                     CASE WHEN v_obs_item <> ''
                          THEN ' (obs: ' || v_obs_item || ')'
                          ELSE '' END;

      INSERT INTO public.pedido_itens (
        pedido_id, produto_id, nome, preco_unitario, quantidade
      ) VALUES (
        p_id, v_pid, v_nome_item, v_preco, v_qtd
      );
    END LOOP;

    -- Reserva atomica: debita estoque, grava reservas + comprovante no ledger.
    v_res := public.reservar_pedido_atomico(p_id);
    IF v_res IS NULL
       OR COALESCE(v_res->>'status', '') NOT IN ('reservado', 'ja_reservado') THEN
      RAISE EXCEPTION USING
        ERRCODE = 'P0095',
        MESSAGE = 'reserva_nao_confirmada',
        DETAIL  = COALESCE(v_res::text, '{"status":"reserva_nula"}');
    END IF;

    -- Historico obrigatorio DENTRO do bloco: falha aqui desfaz tudo.
    INSERT INTO public.pedido_status_historico (
      pedido_id, de_status, para_status, actor, motivo
    ) VALUES (
      p_id, NULL, 'recebido', v_uid, 'criacao_atomica:' || v_canal
    );

  EXCEPTION
    WHEN SQLSTATE 'P0095' THEN
      GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
      -- O bloco interno ja foi revertido (pedido/itens/reserva/historico).
      RETURN COALESCE(NULLIF(v_detail, ''), '{"status":"reserva_nao_confirmada"}')::jsonb;
  END;

  RETURN jsonb_build_object(
    'status', 'criado',
    'pedido_id', p_id,
    'numero', v_numero,
    'canal', v_canal,
    'subtotal', v_subtotal,
    'taxa_entrega', v_taxa,
    'desconto', v_desc,
    'total', v_total,
    'pagamento_status', v_pag_status,
    'pagamento_modalidade', v_modalidade,
    'distancia_km', v_dist_km,
    'valor_por_km', v_vpk,
    'entrega_gratis', v_entrega_gratis,
    'reserva', v_res
  );

EXCEPTION
  WHEN OTHERS THEN
    -- Nao expor SQLERRM (pode conter valores de dados). Nao ha escrita parcial:
    -- o bloco que escreveu ja foi revertido antes de chegar aqui.
    RETURN jsonb_build_object('status', 'erro_interno', 'sqlstate', SQLSTATE);
END;
$function$;
$rec0143$]),
  ('20261128071002', 'pdv_atomico_contrato_0142_0144', ARRAY[$rec0144$
-- 0144 — integração atômica do PDV ao contrato canônico da 0142.
--
-- MINUTA LOCAL — NÃO APLICADA. Depende de autorização expressa, backup
-- recuperável atualizado, janela coordenada e validação manual. Destino
-- autorizado somente com declaração explícita: lflzlcqinarrcgncafol.
--
-- Problema tratado: hoje o PDV cria o pedido já `pago`; a trigger da 0106
-- grava o ledger com a forma preferida e sem forma efetiva/valor entregue/
-- troco. Esta minuta NÃO altera pedidos históricos, não faz backfill e não
-- cria um segundo ledger. Para vendas futuras, a criação passa a nascer
-- `pendente` e cada linha de pagamento é registrada pela RPC canônica
-- `registrar_pagamento_pedido_efetivo` (0142), na mesma transação.
--
-- Regras propostas:
--   - dinheiro exige sessão de caixa aberta e é vinculado a ela;
--   - Pix/crédito/débito exigem confirmação efetiva e não dependem do caixa
--     físico;
--   - pedidos podem ser montados/nascem pendentes com caixa fechado;
--   - a soma das linhas deve fechar exatamente com o total do pedido;
--   - chaves de idempotência são derivadas do UUID do pedido + índice da
--     linha, distintas entre si; repetição devolve `repetido`, sem novo
--     evento; divergência de sessão na repetição é recusada;
--   - um pedido pré-existente criado pelo fluxo antigo é devolvido como
--     `ja_criado_legado`, sem nenhum pagamento novo.
--
-- Reversão local: scripts/central-pg17/reverter-0144.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.pedido_pagamento_eventos
  ADD COLUMN IF NOT EXISTS origem text,
  ADD COLUMN IF NOT EXISTS caixa_sessao_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'pedido_pagamento_eventos_origem_check'
  ) THEN
    ALTER TABLE public.pedido_pagamento_eventos
      ADD CONSTRAINT pedido_pagamento_eventos_origem_check
      CHECK (origem IS NULL OR btrim(origem) IN ('checkout', 'pdv', 'atendente'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'pedido_pagamento_eventos_caixa_sessao_fk'
  ) THEN
    ALTER TABLE public.pedido_pagamento_eventos
      ADD CONSTRAINT pedido_pagamento_eventos_caixa_sessao_fk
      FOREIGN KEY (caixa_sessao_id) REFERENCES public.caixa_sessoes(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS pedido_pagamento_eventos_caixa_sessao_idx
  ON public.pedido_pagamento_eventos (caixa_sessao_id)
  WHERE caixa_sessao_id IS NOT NULL;

-- Registro atômico: criação pendente + uma chamada por linha à RPC da 0142.
-- Nenhuma capacidade é concedida por esta função; as verificações da criação
-- e da RPC canônica continuam sendo as autoridades.
CREATE OR REPLACE FUNCTION public.registrar_venda_pdv_atomica(
  p_id uuid,
  p_dados jsonb,
  p_itens jsonb,
  p_pagamentos jsonb,
  p_caixa_sessao_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_dados jsonb;
  v_pagamentos jsonb;
  v_linha jsonb;
  v_criacao jsonb;
  v_resposta jsonb;
  v_item jsonb;
  v_itens jsonb := '[]'::jsonb;
  v_status text;
  v_pedido_id uuid;
  v_total_centavos bigint;
  v_soma bigint := 0;
  v_i integer;
  v_meio text;
  v_valor bigint;
  v_entregue bigint;
  v_confirmado boolean;
  v_chave text;
  v_evento_id uuid;
  v_evento_origem text;
  v_evento_sessao uuid;
  v_sessao_status text;
  v_detalhe text;
BEGIN
  IF v_uid IS NULL
     OR NOT (
       public.has_role(v_uid, 'admin'::public.app_role)
       OR public.has_role(v_uid, 'atendente'::public.app_role)
     )
     OR NOT neia_operacao.tem_capacidade(v_uid, 'receber_pagamento') THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;

  IF p_id IS NULL
     OR jsonb_typeof(p_dados) <> 'object'
     OR jsonb_typeof(p_itens) <> 'array'
     OR jsonb_array_length(p_itens) = 0
     OR jsonb_typeof(p_pagamentos) <> 'array'
     OR jsonb_array_length(p_pagamentos) = 0 THEN
    RETURN jsonb_build_object('status', 'preparacao_pdv_invalida');
  END IF;

  -- O cliente nunca decide que o pedido nasce pago. A preferência original
  -- continua em p_dados.forma_pagamento; apenas o nascimento é forçado a
  -- pendente para que o ledger seja gravado pela RPC efetiva.
  v_dados := jsonb_set(p_dados, '{pagamento_imediato}', 'false'::jsonb, true);
  v_pagamentos := p_pagamentos;

  FOR v_i IN 0..jsonb_array_length(v_pagamentos) - 1 LOOP
    v_linha := v_pagamentos -> v_i;
    IF jsonb_typeof(v_linha) <> 'object' THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;

    v_meio := lower(btrim(COALESCE(v_linha ->> 'meio', '')));
    IF v_meio NOT IN ('dinheiro', 'pix', 'credito', 'debito')
       OR jsonb_typeof(v_linha -> 'valor_centavos') <> 'number'
       OR (v_linha ->> 'valor_centavos') !~ '^[0-9]{1,12}$' THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;
    v_valor := (v_linha ->> 'valor_centavos')::bigint;
    IF v_valor <= 0 THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;

    v_confirmado := CASE
      WHEN jsonb_typeof(v_linha -> 'confirmado') = 'boolean'
        THEN (v_linha ->> 'confirmado')::boolean
      ELSE false
    END;
    v_entregue := NULL;

    IF v_meio = 'dinheiro' THEN
      IF jsonb_typeof(v_linha -> 'valor_entregue_centavos') <> 'number'
         OR (v_linha ->> 'valor_entregue_centavos') !~ '^[0-9]{1,12}$' THEN
        RETURN jsonb_build_object(
          'status', 'pagamentos_invalidos', 'linha', v_i + 1,
          'detalhe', 'informe o valor entregue em dinheiro'
        );
      END IF;
      v_entregue := (v_linha ->> 'valor_entregue_centavos')::bigint;
      IF v_entregue < v_valor THEN
        RETURN jsonb_build_object(
          'status', 'pagamentos_invalidos', 'linha', v_i + 1,
          'detalhe', 'valor entregue menor que o devido'
        );
      END IF;
      v_confirmado := false;
    ELSIF v_confirmado IS NOT TRUE
       OR (v_linha ? 'valor_entregue_centavos'
           AND jsonb_typeof(v_linha -> 'valor_entregue_centavos') IS DISTINCT FROM 'null') THEN
      RETURN jsonb_build_object(
        'status', 'confirmacao_efetiva_requerida', 'linha', v_i + 1
      );
    END IF;

    v_soma := v_soma + v_valor;
  END LOOP;

  -- Dinheiro exige caixa aberto. Pix/cartão não dependem do caixa físico,
  -- mas um sessão informada precisa estar aberta para ser vinculada.
  IF p_caixa_sessao_id IS NOT NULL THEN
    SELECT status INTO v_sessao_status
      FROM public.caixa_sessoes
     WHERE id = p_caixa_sessao_id
     FOR SHARE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'sessao_caixa_invalida');
    END IF;
    IF v_sessao_status <> 'aberta' THEN
      RETURN jsonb_build_object('status', 'caixa_fechado');
    END IF;
  ELSIF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(v_pagamentos) AS e(valor)
     WHERE lower(btrim(COALESCE(e.valor ->> 'meio', ''))) = 'dinheiro'
  ) THEN
    RETURN jsonb_build_object('status', 'caixa_fechado');
  END IF;

  BEGIN
    -- A criação e todos os recebimentos vivem na mesma transação. Qualquer
    -- recusa abaixo lança exceção com SQLSTATE próprio: o bloco interno é
    -- revertido (pedido, reservas, histórico e ledger) antes do retorno JSON.
    v_criacao := public.criar_pedido_com_reserva(p_id, 'pdv', v_dados, p_itens);
    v_status := COALESCE(v_criacao ->> 'status', '');
    IF v_status NOT IN ('criado', 'ja_criado') THEN
      RAISE EXCEPTION 'criacao_recusada'
        USING ERRCODE = 'P0144', DETAIL = v_criacao::text;
    END IF;

    v_pedido_id := COALESCE((v_criacao ->> 'pedido_id')::uuid, p_id);
    v_total_centavos := round((v_criacao ->> 'total')::numeric * 100)::bigint;
    IF v_soma <> v_total_centavos THEN
      RAISE EXCEPTION 'soma_pagamentos_divergente'
        USING ERRCODE = 'P0144',
              DETAIL = jsonb_build_object(
                'total_centavos', v_total_centavos,
                'soma_centavos', v_soma
              )::text;
    END IF;

    -- Pedido pré-existente do fluxo antigo já tem ledger da 0106. Nunca
    -- acrescentar um evento novo nem reescrever o evento antigo.
    IF v_status = 'ja_criado' AND EXISTS (
      SELECT 1
        FROM public.pedido_pagamento_eventos
       WHERE pedido_id = v_pedido_id
         AND (chave_idempotencia IS NULL
              OR chave_idempotencia NOT LIKE 'pdv:' || v_pedido_id::text || ':%')
    ) THEN
      RAISE EXCEPTION 'ja_criado_legado'
        USING ERRCODE = 'P0144',
              DETAIL = 'pedido existente fora do contrato atômico; nenhum pagamento foi registrado';
    END IF;

    FOR v_i IN 0..jsonb_array_length(v_pagamentos) - 1 LOOP
      v_linha := v_pagamentos -> v_i;
      v_meio := lower(btrim(COALESCE(v_linha ->> 'meio', '')));
      v_valor := (v_linha ->> 'valor_centavos')::bigint;
      v_entregue := CASE
        WHEN jsonb_typeof(v_linha -> 'valor_entregue_centavos') = 'number'
          THEN (v_linha ->> 'valor_entregue_centavos')::bigint
        ELSE NULL
      END;
      v_confirmado := CASE
        WHEN jsonb_typeof(v_linha -> 'confirmado') = 'boolean'
          THEN (v_linha ->> 'confirmado')::boolean
        ELSE false
      END;
      -- Chave derivada: estável na repetição, distinta por linha e impossível
      -- de colidir com a chave `pedido:confirmacao:` da trigger antiga.
      v_chave := 'pdv:' || v_pedido_id::text || ':' || (v_i + 1)::text;

      v_resposta := public.registrar_pagamento_pedido_efetivo(
        p_pedido_id => v_pedido_id,
        p_valor_centavos => v_valor,
        p_chave_idempotencia => v_chave,
        p_forma_efetiva => v_meio,
        p_valor_entregue_centavos => v_entregue,
        p_confirmado => v_confirmado
      );

      IF COALESCE(v_resposta ->> 'status', '') NOT IN ('registrado', 'repetido')
         OR NULLIF(v_resposta ->> 'evento_id', '') IS NULL THEN
        RAISE EXCEPTION 'pagamento_recusado'
          USING ERRCODE = 'P0144',
                DETAIL = jsonb_build_object(
                  'linha', v_i + 1, 'resposta', v_resposta
                )::text;
      END IF;

      v_evento_id := (v_resposta ->> 'evento_id')::uuid;
      IF v_resposta ->> 'status' = 'repetido' THEN
        SELECT origem, caixa_sessao_id
          INTO v_evento_origem, v_evento_sessao
          FROM public.pedido_pagamento_eventos
         WHERE id = v_evento_id;
        IF v_evento_origem IS DISTINCT FROM 'pdv'
           OR v_evento_sessao IS DISTINCT FROM p_caixa_sessao_id THEN
          RAISE EXCEPTION 'idempotencia_divergente_sessao'
            USING ERRCODE = 'P0144',
                  DETAIL = jsonb_build_object('linha', v_i + 1)::text;
        END IF;
      ELSE
        -- Atualiza somente o evento recém-criado pela RPC canônica: nenhuma
        -- linha nova é inserida aqui e nenhum evento antigo é tocado.
        UPDATE public.pedido_pagamento_eventos
           SET origem = 'pdv',
               caixa_sessao_id = p_caixa_sessao_id
         WHERE id = v_evento_id;
      END IF;

      v_item := jsonb_build_object(
        'linha', v_i + 1,
        'meio', v_meio,
        'valor_centavos', v_valor,
        'chave_idempotencia', v_chave,
        'status', v_resposta ->> 'status',
        'evento_id', v_evento_id,
        'troco_centavos', v_resposta ->> 'troco_centavos',
        'saldo_centavos', v_resposta ->> 'saldo_centavos'
      );
      v_itens := v_itens || jsonb_build_array(v_item);
    END LOOP;
  EXCEPTION
    WHEN SQLSTATE 'P0144' THEN
      GET STACKED DIAGNOSTICS v_detalhe = PG_EXCEPTION_DETAIL;
      RETURN jsonb_build_object('status', SQLERRM, 'detalhe', v_detalhe);
  END;

  RETURN jsonb_build_object(
    'status', v_status,
    'pedido_id', v_pedido_id,
    'numero', v_criacao ->> 'numero',
    'total_centavos', v_total_centavos,
    'origem', 'pdv',
    'caixa_sessao_id', p_caixa_sessao_id,
    'pagamentos', v_itens
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  TO authenticated;

-- A consulta por chave continua sendo a única forma segura de resolver uma
-- resposta inconclusiva. As duas colunas novas são apenas informação extra.
CREATE OR REPLACE FUNCTION public.verificar_recebimento_por_chave(
  p_chave_idempotencia text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_evento public.pedido_pagamento_eventos%ROWTYPE;
BEGIN
  IF p_chave_idempotencia IS NULL
     OR length(btrim(p_chave_idempotencia)) NOT BETWEEN 1 AND 160 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;
  IF NOT neia_operacao.tem_capacidade(auth.uid(), 'receber_pagamento') THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'financeiro')
    OR public.has_role(auth.uid(), 'atendente')
  ) THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;
  SELECT * INTO v_evento FROM public.pedido_pagamento_eventos
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'nao_registrado');
  END IF;
  RETURN jsonb_build_object(
    'status', 'registrado',
    'evento_id', v_evento.id,
    'pedido_id', v_evento.pedido_id,
    'tipo', v_evento.tipo,
    'valor_centavos', v_evento.valor_centavos,
    'forma_efetiva', COALESCE(v_evento.forma_pagamento_efetiva, v_evento.forma_pagamento),
    'valor_entregue_centavos', v_evento.valor_entregue_centavos,
    'troco_centavos', v_evento.troco_centavos,
    'origem', v_evento.origem,
    'caixa_sessao_id', v_evento.caixa_sessao_id,
    'created_at', v_evento.created_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verificar_recebimento_por_chave(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verificar_recebimento_por_chave(text)
  TO authenticated;

COMMIT;
$rec0144$])
ON CONFLICT (version) DO NOTHING;

COMMIT;
