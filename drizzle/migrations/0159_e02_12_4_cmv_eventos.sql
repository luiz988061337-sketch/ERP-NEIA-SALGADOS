-- ============================================================================
-- 0159 — E02.12.4.1: rastreabilidade reserva -> lote, ledger auditável de CMV e
-- integração com a DRE do Financeiro Premium existente.
-- PREPARADO LOCAL. NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- Contexto obrigatório (0088/0091/0151):
--   O modelo autoritativo de reserva (0088) debita `produtos.estoque` e grava
--   o ledger `estoque_movimentacoes` com referencia_id = reserva.id,
--   referencia_tipo = 'reserva_estoque' e lote_id NULL. O lote físico NÃO é
--   registrado nesse caminho, e `lotes.restante` não é debitado por ele.
--   Sem rastreabilidade de lote não é possível apurar CMV histórico: este
--   arquivo cria APENAS o elo que falta (alocação declarada da reserva em
--   lotes já existentes), sem criar um segundo controle de estoque.
--
-- Separação de eventos (nada se mistura):
--   reserva          -> não gera CMV (evento informativo, custo nulo)
--   retirada         -> não é venda
--   consumo_producao -> custo do lote, não é venda
--   venda            -> receita por competência
--   cmv              -> custo histórico reconhecido UMA vez por pedido
--   cancelamento     -> estorna o CMV; perda só com reclassificação explícita
--   devolucao        -> não devolve estoque automaticamente
--   perda            -> separada do CMV
--   estorno          -> somente admin + autorização explícita (append-only)
--
-- O ledger financeiro (contas/caixa) NÃO é duplicado: `cmv_apurado_periodo`
-- devolve números para a DRE existente usar como `cmvConsumo`. Nenhum preço
-- comercial é alterado.
-- ============================================================================
BEGIN;

-- =============================================
-- 1. Preflight
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.pedidos') IS NULL
     OR to_regclass('public.estoque_movimentacoes') IS NULL
     OR to_regclass('public.reservas_estoque') IS NULL
     OR to_regclass('public.lotes') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: 0023/0042/0088 antes da 0159';
  END IF;
  IF to_regclass('public.lote_fabricado_custo') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: lote_fabricado_custo (0158)';
  END IF;
  IF to_regprocedure('public.pedidos_teste_ids()') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: pedidos_teste_ids (0154)';
  END IF;
END $$;

-- =============================================
-- 2. Elo reserva -> lote (rastreabilidade; NÃO movimenta estoque)
-- =============================================
CREATE TABLE IF NOT EXISTS public.reserva_lote_alocacao (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reserva_id           uuid NOT NULL REFERENCES public.reservas_estoque(id) ON DELETE CASCADE,
  lote_id              uuid NOT NULL REFERENCES public.lotes(id) ON DELETE RESTRICT,
  quantidade           integer NOT NULL CHECK (quantidade > 0),
  chave_idempotencia   uuid,
  criado_por           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reserva_id, lote_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS reserva_lote_alocacao_chave_key
  ON public.reserva_lote_alocacao (chave_idempotencia)
  WHERE chave_idempotencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS reserva_lote_alocacao_reserva_idx
  ON public.reserva_lote_alocacao (reserva_id);
CREATE INDEX IF NOT EXISTS reserva_lote_alocacao_lote_idx
  ON public.reserva_lote_alocacao (lote_id);

COMMENT ON TABLE public.reserva_lote_alocacao IS
  'E02.12.4.1: qual lote físico atendeu a reserva. Rastreabilidade para CMV; NÃO debita estoque nem lotes (o débito continua sendo o da 0088).';

CREATE OR REPLACE FUNCTION public.alocar_reserva_lote(
  p_reserva_id uuid,
  p_lote_id uuid,
  p_quantidade integer,
  p_chave_idempotencia uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_reserva public.reservas_estoque;
  v_lote public.lotes;
  v_ja integer;
  v_existente public.reserva_lote_alocacao;
  v_id uuid;
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin')
          OR public.has_role(v_uid, 'financeiro')
          OR public.has_role(v_uid, 'producao')) THEN
    RAISE EXCEPTION 'sem_permissao_alocacao_reserva';
  END IF;
  IF p_reserva_id IS NULL OR p_lote_id IS NULL OR p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'alocacao_invalida';
  END IF;

  IF p_chave_idempotencia IS NOT NULL THEN
    SELECT * INTO v_existente FROM public.reserva_lote_alocacao
     WHERE chave_idempotencia = p_chave_idempotencia;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'status', 'ja_alocado', 'alocacao_id', v_existente.id,
        'reserva_id', v_existente.reserva_id, 'lote_id', v_existente.lote_id,
        'quantidade', v_existente.quantidade
      );
    END IF;
  END IF;

  SELECT * INTO v_reserva FROM public.reservas_estoque
   WHERE id = p_reserva_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reserva_nao_encontrada';
  END IF;
  IF v_reserva.status NOT IN ('ativa', 'consumida') THEN
    RAISE EXCEPTION 'reserva_nao_ativa: %', v_reserva.status;
  END IF;
  IF v_reserva.produto_id IS NULL THEN
    RAISE EXCEPTION 'reserva_sem_produto';
  END IF;

  SELECT * INTO v_lote FROM public.lotes WHERE id = p_lote_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lote_nao_encontrado';
  END IF;
  IF v_lote.produto_id <> v_reserva.produto_id THEN
    RAISE EXCEPTION 'lote_de_outro_produto';
  END IF;
  IF v_lote.status <> 'ativo' THEN
    RAISE EXCEPTION 'lote_inativo: %', v_lote.status;
  END IF;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_ja
    FROM public.reserva_lote_alocacao WHERE reserva_id = p_reserva_id;
  IF v_ja + p_quantidade > v_reserva.quantidade THEN
    RAISE EXCEPTION 'alocacao_excede_reserva: reservado %, alocado %, pedido %',
      v_reserva.quantidade, v_ja, p_quantidade;
  END IF;

  INSERT INTO public.reserva_lote_alocacao
    (reserva_id, lote_id, quantidade, chave_idempotencia, criado_por)
  VALUES (p_reserva_id, p_lote_id, p_quantidade, p_chave_idempotencia, v_uid)
  RETURNING id INTO v_id;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (v_uid, 'reserva_lote_alocado',
          'reserva ' || p_reserva_id::text || ' · lote ' || p_lote_id::text ||
          ' · ' || p_quantidade::text || ' un');

  RETURN jsonb_build_object(
    'status', 'alocado', 'alocacao_id', v_id,
    'reserva_id', p_reserva_id, 'lote_id', p_lote_id,
    'quantidade', p_quantidade
  );
END;
$$;

COMMENT ON FUNCTION public.alocar_reserva_lote(uuid, uuid, integer, uuid) IS
  'E02.12.4.1: declara qual lote atendeu a reserva (rastreabilidade de CMV). Não debita estoque/lote; não cria segunda baixa.';

-- =============================================
-- 3. Ledger append-only de CMV
-- =============================================
CREATE TABLE IF NOT EXISTS public.cmv_eventos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave        text NOT NULL UNIQUE,
  fingerprint  text NOT NULL,
  pedido_id    uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  tipo         text NOT NULL CHECK (tipo IN (
    'reserva','retirada','consumo_producao','venda','cmv',
    'cancelamento','devolucao','perda','estorno'
  )),
  valor        numeric(14,4),
  custo        numeric(14,4),
  composicao   jsonb NOT NULL DEFAULT '[]'::jsonb,
  status       text NOT NULL DEFAULT 'confirmado'
               CHECK (status IN ('confirmado','estimado','parcial','desconhecido')),
  autorizado   boolean NOT NULL DEFAULT false,
  corrige      uuid REFERENCES public.cmv_eventos(id) ON DELETE RESTRICT,
  motivo       text NOT NULL DEFAULT '',
  criado_por   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cmv_eventos_pedido_idx ON public.cmv_eventos (pedido_id);
CREATE INDEX IF NOT EXISTS cmv_eventos_tipo_idx ON public.cmv_eventos (tipo);
CREATE INDEX IF NOT EXISTS cmv_eventos_criado_idx ON public.cmv_eventos (criado_em);

-- Um único CMV ativo por pedido. Correções passam a referenciar o anterior.
CREATE UNIQUE INDEX IF NOT EXISTS cmv_eventos_cmv_unico
  ON public.cmv_eventos (pedido_id)
  WHERE tipo = 'cmv' AND corrige IS NULL;

COMMENT ON TABLE public.cmv_eventos IS
  'E02.12.4.1: ledger append-only. Reserva/retirada não geram custo; CMV uma vez por pedido; correção/estorno por evento novo, nunca por UPDATE/DELETE.';

-- =============================================
-- 4. Registro genérico e idempotente de evento
-- =============================================
CREATE OR REPLACE FUNCTION public.registrar_evento_cmv(
  p_pedido_id uuid,
  p_tipo text,
  p_chave text,
  p_valor numeric DEFAULT NULL,
  p_custo numeric DEFAULT NULL,
  p_composicao jsonb DEFAULT '[]'::jsonb,
  p_status text DEFAULT NULL,
  p_corrige uuid DEFAULT NULL,
  p_motivo text DEFAULT NULL,
  p_autorizado boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_chave text := NULLIF(btrim(COALESCE(p_chave, '')), '');
  v_fingerprint text;
  v_existente public.cmv_eventos;
  v_status text := COALESCE(p_status, 'confirmado');
  v_corrige public.cmv_eventos;
  v_cmv_ativo public.cmv_eventos;
  v_id uuid;
  v_custo numeric := p_custo;
  v_valor numeric := p_valor;
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'financeiro')) THEN
    RAISE EXCEPTION 'sem_permissao_cmv';
  END IF;
  IF p_pedido_id IS NULL OR v_chave IS NULL OR length(v_chave) < 8 THEN
    RAISE EXCEPTION 'chave_obrigatoria';
  END IF;
  IF p_tipo NOT IN ('reserva','retirada','consumo_producao','venda','cmv',
                    'cancelamento','devolucao','perda','estorno') THEN
    RAISE EXCEPTION 'tipo_invalido: %', p_tipo;
  END IF;
  IF v_status NOT IN ('confirmado','estimado','parcial','desconhecido') THEN
    RAISE EXCEPTION 'status_invalido: %', v_status;
  END IF;

  v_fingerprint := jsonb_build_array(
    p_pedido_id, p_tipo, p_valor, p_custo, p_composicao, v_status, p_corrige,
    btrim(COALESCE(p_motivo, '')), COALESCE(p_autorizado, false), v_uid
  )::text;

  SELECT * INTO v_existente FROM public.cmv_eventos WHERE chave = v_chave;
  IF FOUND THEN
    IF v_existente.fingerprint IS DISTINCT FROM v_fingerprint THEN
      RETURN jsonb_build_object('status', 'chave_conflito', 'evento_id', v_existente.id);
    END IF;
    RETURN jsonb_build_object(
      'status', 'ja_registrado', 'evento_id', v_existente.id,
      'tipo', v_existente.tipo, 'custo', v_existente.custo,
      'cmv_status', v_existente.status
    );
  END IF;

  -- Reserva, retirada e consumo de produção nunca carregam custo de CMV.
  IF p_tipo IN ('reserva','retirada','consumo_producao') THEN
    v_custo := NULL;
    v_valor := NULL;
  END IF;

  IF p_tipo = 'venda' AND (v_valor IS NULL OR v_valor < 0) THEN
    RAISE EXCEPTION 'venda_sem_valor';
  END IF;

  IF p_tipo = 'cmv' THEN
    IF p_corrige IS NULL THEN
      SELECT * INTO v_cmv_ativo FROM public.cmv_eventos
       WHERE pedido_id = p_pedido_id AND tipo = 'cmv' AND corrige IS NULL
       LIMIT 1;
      IF FOUND THEN
        RETURN jsonb_build_object(
          'status', 'ja_reconhecido', 'evento_id', v_cmv_ativo.id,
          'custo', v_cmv_ativo.custo, 'cmv_status', v_cmv_ativo.status
        );
      END IF;
    ELSE
      SELECT * INTO v_corrige FROM public.cmv_eventos WHERE id = p_corrige;
      IF NOT FOUND OR v_corrige.tipo <> 'cmv' OR v_corrige.pedido_id <> p_pedido_id THEN
        RAISE EXCEPTION 'correcao_invalida';
      END IF;
    END IF;
    IF v_status IN ('confirmado','estimado') AND (v_custo IS NULL OR v_custo < 0) THEN
      RAISE EXCEPTION 'cmv_confirmado_sem_custo';
    END IF;
  END IF;

  IF p_tipo = 'perda' AND (v_custo IS NULL OR v_custo <= 0) THEN
    RAISE EXCEPTION 'perda_sem_custo';
  END IF;

  IF p_tipo = 'estorno' THEN
    IF p_autorizado IS NOT TRUE OR NOT public.has_role(v_uid, 'admin') THEN
      RAISE EXCEPTION 'estorno_sem_autorizacao';
    END IF;
    IF p_corrige IS NULL THEN
      SELECT * INTO v_corrige FROM public.cmv_eventos
       WHERE pedido_id = p_pedido_id AND tipo = 'cmv' AND corrige IS NULL
       ORDER BY criado_em DESC LIMIT 1;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'estorno_sem_cmv';
      END IF;
      p_corrige := v_corrige.id;
    END IF;
    IF v_custo IS NULL OR v_custo >= 0 THEN
      RAISE EXCEPTION 'estorno_deve_ser_negativo';
    END IF;
    v_status := 'confirmado';
  END IF;

  INSERT INTO public.cmv_eventos (
    chave, fingerprint, pedido_id, tipo, valor, custo, composicao, status,
    autorizado, corrige, motivo, criado_por
  ) VALUES (
    v_chave, v_fingerprint, p_pedido_id, p_tipo, v_valor, v_custo,
    COALESCE(p_composicao, '[]'::jsonb), v_status,
    COALESCE(p_autorizado, false), p_corrige,
    left(btrim(COALESCE(p_motivo, '')), 500), v_uid
  ) RETURNING id INTO v_id;

  INSERT INTO public.admin_logs (actor, acao, detalhe)
  VALUES (v_uid, 'cmv_evento',
          p_tipo || ' pedido ' || p_pedido_id::text ||
          CASE WHEN v_custo IS NOT NULL THEN ' · custo ' || v_custo::text ELSE '' END);

  RETURN jsonb_build_object(
    'status', 'registrado', 'evento_id', v_id, 'tipo', p_tipo,
    'custo', v_custo, 'cmv_status', v_status
  );
END;
$$;

COMMENT ON FUNCTION public.registrar_evento_cmv(uuid, text, text, numeric, numeric, jsonb, text, uuid, text, boolean) IS
  'E02.12.4.1: evento append-only e idempotente. Reserva/retirada não geram custo; estorno exige admin + autorização.';

-- =============================================
-- 5. Reconhecimento do CMV do pedido (competência na efetivação)
-- =============================================
-- Proposta a aprovar pelo proprietário: venda efetivada quando o pedido está
-- 'entregue' e existe entrega (entregue_em) ou retirada (retirado_em).
-- O custo vem do lote fabricado (0158) atribuído à reserva; sem atribuição o
-- status é 'parcial'/'desconhecido' — nunca zero confirmado.
-- Contrato de leitura para o reconhecimento manual e o futuro consumidor
-- das confirmações de entrega e retirada. Esta função não grava eventos.
CREATE FUNCTION public.cmv_pedido_efetivado(
  p_status text, p_entregue_em timestamptz, p_retirado_em timestamptz
) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT p_status IS NOT DISTINCT FROM 'entregue'
     AND (p_entregue_em IS NOT NULL OR p_retirado_em IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.cmv_pedido_efetivado(text, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.reconhecer_cmv_pedido(
  p_pedido_id uuid,
  p_chave text,
  p_motivo text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pedido record;
  v_chave text := NULLIF(btrim(COALESCE(p_chave, '')), '');
  v_existente public.cmv_eventos;
  v_linha record;
  v_total_alocado numeric := 0;
  v_total_reservado numeric := 0;
  v_custo_total numeric := 0;
  v_tem_confirmado boolean := false;
  v_tem_estimado boolean := false;
  v_tem_sem_custo boolean := false;
  v_nao_rastreado boolean := false;
  v_status text;
  v_composicao jsonb := '[]'::jsonb;
  v_custo_linha numeric;
  v_evento jsonb;
  v_linhas integer := 0;
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'financeiro')) THEN
    RAISE EXCEPTION 'sem_permissao_cmv';
  END IF;
  IF v_chave IS NULL OR length(v_chave) < 8 THEN
    RAISE EXCEPTION 'chave_obrigatoria';
  END IF;

  SELECT * INTO v_existente FROM public.cmv_eventos WHERE chave = v_chave;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'ja_registrado', 'evento_id', v_existente.id,
      'custo', v_existente.custo, 'cmv_status', v_existente.status
    );
  END IF;

  SELECT * INTO v_existente FROM public.cmv_eventos
   WHERE pedido_id = p_pedido_id AND tipo = 'cmv' AND corrige IS NULL
   LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'ja_reconhecido', 'evento_id', v_existente.id,
      'custo', v_existente.custo, 'cmv_status', v_existente.status
    );
  END IF;

  SELECT p.id, p.status, p.total, p.entregue_em, p.retirado_em
    INTO v_pedido
    FROM public.pedidos p WHERE p.id = p_pedido_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'pedido_inexistente');
  END IF;
  IF NOT public.cmv_pedido_efetivado(v_pedido.status::text, v_pedido.entregue_em, v_pedido.retirado_em) THEN
    RETURN jsonb_build_object(
      'status', 'venda_nao_efetivada',
      'motivo', 'CMV só é reconhecido após entrega/retirada efetiva do cliente'
    );
  END IF;

  SELECT COALESCE(SUM(r.quantidade), 0) INTO v_total_reservado
    FROM public.reservas_estoque r
   WHERE r.pedido_id = p_pedido_id AND r.status IN ('ativa', 'consumida');

  -- Alocação explícita (0159) tem prioridade; o caminho legado (0042), que
  -- gravava lote na reserva, é recuperado como fonte histórica.
  FOR v_linha IN
    WITH aloc AS (
      SELECT a.lote_id, SUM(a.quantidade)::numeric AS qtd
        FROM public.reserva_lote_alocacao a
        JOIN public.reservas_estoque r ON r.id = a.reserva_id
       WHERE r.pedido_id = p_pedido_id AND r.status IN ('ativa', 'consumida')
       GROUP BY a.lote_id
    ), legado AS (
      SELECT m.lote_id, SUM(-m.quantidade)::numeric AS qtd
        FROM public.estoque_movimentacoes m
       WHERE m.referencia_id = p_pedido_id
         AND m.referencia_tipo = 'pedido'
         AND m.tipo = 'reserva'
         AND m.quantidade < 0
         AND m.lote_id IS NOT NULL
       GROUP BY m.lote_id
    ), merged AS (
      SELECT COALESCE(a.lote_id, l.lote_id) AS lote_id,
             COALESCE(a.qtd, l.qtd) AS qtd
        FROM aloc a
        FULL JOIN legado l ON l.lote_id = a.lote_id
    )
    SELECT m.lote_id, lo.produto_id, m.qtd AS quantidade,
           c.custo_unitario, c.status AS status_lote, c.ficha_id
      FROM merged m
      LEFT JOIN public.lotes lo ON lo.id = m.lote_id
      LEFT JOIN public.lote_fabricado_custo c ON c.lote_id = m.lote_id
     ORDER BY m.lote_id
  LOOP
    v_linhas := v_linhas + 1;
    v_total_alocado := v_total_alocado + COALESCE(v_linha.quantidade, 0);
    IF v_linha.custo_unitario IS NOT NULL AND v_linha.custo_unitario > 0
       AND v_linha.status_lote IN ('confirmado', 'estimado') THEN
      v_custo_linha := COALESCE(v_linha.quantidade, 0) * v_linha.custo_unitario;
      v_custo_total := v_custo_total + v_custo_linha;
      IF v_linha.status_lote = 'confirmado' THEN
        v_tem_confirmado := true;
      ELSE
        v_tem_estimado := true;
      END IF;
    ELSE
      v_custo_linha := 0;
      v_tem_sem_custo := true;
    END IF;
    v_composicao := v_composicao || jsonb_build_array(jsonb_build_object(
      'lote_id', v_linha.lote_id,
      'produto_id', v_linha.produto_id,
      'quantidade', v_linha.quantidade,
      'custo_unitario', v_linha.custo_unitario,
      'custo', v_custo_linha,
      'status', COALESCE(v_linha.status_lote, 'desconhecido')
    ));
  END LOOP;

  -- Reserva sem lote atribuído: parte do custo não é rastreável.
  IF v_total_alocado < v_total_reservado THEN
    v_nao_rastreado := true;
    v_composicao := v_composicao || jsonb_build_array(jsonb_build_object(
      'lote_id', NULL,
      'quantidade', v_total_reservado - v_total_alocado,
      'custo', 0,
      'status', 'sem_lote_atribuido'
    ));
  END IF;

  IF v_linhas = 0 AND v_total_reservado = 0 THEN
    v_status := 'desconhecido';
    v_custo_total := NULL;
    v_composicao := jsonb_build_array(jsonb_build_object(
      'status', 'sem_reserva_ou_lote'
    ));
  ELSIF v_nao_rastreado OR (v_tem_sem_custo AND (v_tem_confirmado OR v_tem_estimado)) THEN
    v_status := CASE WHEN v_tem_confirmado OR v_tem_estimado THEN 'parcial' ELSE 'desconhecido' END;
    IF v_status = 'desconhecido' THEN
      v_custo_total := NULL;
    END IF;
  ELSIF v_tem_sem_custo THEN
    v_status := 'desconhecido';
    v_custo_total := NULL;
  ELSIF v_tem_estimado THEN
    v_status := 'estimado';
  ELSE
    v_status := 'confirmado';
  END IF;

  -- Receita por competência (informativa; caixa continua no ledger existente).
  PERFORM public.registrar_evento_cmv(
    p_pedido_id, 'venda', v_chave || ':venda',
    COALESCE(v_pedido.total, 0), NULL, '[]'::jsonb, 'confirmado',
    NULL, p_motivo, false
  );

  v_evento := public.registrar_evento_cmv(
    p_pedido_id, 'cmv', v_chave,
    COALESCE(v_pedido.total, 0), v_custo_total, v_composicao, v_status,
    NULL, p_motivo, false
  );

  RETURN jsonb_build_object(
    'status', 'cmv_reconhecido',
    'evento_id', v_evento->>'evento_id',
    'custo', v_custo_total,
    'cmv_status', v_status,
    'composicao', v_composicao,
    'linhas', v_linhas,
    'reservado', v_total_reservado,
    'alocado', v_total_alocado
  );
END;
$$;

COMMENT ON FUNCTION public.reconhecer_cmv_pedido(uuid, text, text) IS
  'E02.12.4.1: reconhece CMV na efetivação (entrega/retirada) a partir do lote atribuído à reserva. Sem lote/custo => parcial/desconhecido, nunca zero.';

-- =============================================
-- 6. Cancelamento após consumo: estorno + perda explícita
-- =============================================
CREATE OR REPLACE FUNCTION public.cancelar_cmv_pedido(
  p_pedido_id uuid,
  p_chave text,
  p_motivo text,
  p_autorizado boolean,
  p_reclassificar_perda boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cmv public.cmv_eventos;
  v_estorno jsonb;
  v_perda jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'sem_permissao_cancelamento_cmv';
  END IF;
  IF p_autorizado IS NOT TRUE THEN
    RAISE EXCEPTION 'cancelamento_sem_autorizacao';
  END IF;
  IF p_chave IS NULL OR length(btrim(p_chave)) < 8 THEN
    RAISE EXCEPTION 'chave_obrigatoria';
  END IF;
  IF p_motivo IS NULL OR length(btrim(p_motivo)) < 5 THEN
    RAISE EXCEPTION 'motivo_obrigatorio';
  END IF;

  SELECT * INTO v_cmv FROM public.cmv_eventos
   WHERE pedido_id = p_pedido_id AND tipo = 'cmv' AND corrige IS NULL
   ORDER BY criado_em DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'sem_cmv');
  END IF;
  IF EXISTS (SELECT 1 FROM public.cmv_eventos e
              WHERE e.tipo = 'estorno' AND e.corrige = v_cmv.id) THEN
    RETURN jsonb_build_object('status', 'ja_estornado', 'evento_id', v_cmv.id);
  END IF;
  IF v_cmv.custo IS NULL OR v_cmv.custo <= 0 THEN
    RETURN jsonb_build_object('status', 'cmv_sem_custo', 'evento_id', v_cmv.id);
  END IF;

  v_estorno := public.registrar_evento_cmv(
    p_pedido_id, 'estorno', p_chave,
    0, -v_cmv.custo, '[]'::jsonb, 'confirmado', v_cmv.id, p_motivo, true
  );
  IF COALESCE(p_reclassificar_perda, true) THEN
    v_perda := public.registrar_evento_cmv(
      p_pedido_id, 'perda', p_chave || ':perda',
      0, v_cmv.custo, '[]'::jsonb, 'confirmado', NULL,
      left(p_motivo || ' (perda após cancelamento)', 480), false
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'estornado',
    'cmv_evento_id', v_cmv.id,
    'estorno_id', v_estorno->>'evento_id',
    'perda_id', CASE WHEN v_perda IS NULL THEN NULL ELSE v_perda->>'evento_id' END
  );
END;
$$;

COMMENT ON FUNCTION public.cancelar_cmv_pedido(uuid, text, text, boolean, boolean) IS
  'E02.12.4.1: cancelamento após consumo estorna o CMV e registra perda explícita; nada é apagado.';

-- =============================================
-- 7. Indicadores para a DRE (sem segundo controle financeiro)
-- =============================================
CREATE OR REPLACE FUNCTION public.cmv_apurado_periodo(
  p_inicio date,
  p_fim date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_testes uuid[];
  v_cmv numeric;
  v_perdas numeric;
  v_receita numeric;
  v_pedidos integer;
  v_tem_parcial boolean;
  v_tem_desconhecido boolean;
  v_tem_evento boolean;
  v_status text;
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin')
          OR public.has_role(v_uid, 'financeiro')
          OR COALESCE(public.has_role(v_uid, (SELECT r FROM pg_catalog.unnest(pg_catalog.enum_range(NULL::public.app_role)) AS roles(r) WHERE r::text = 'contador')), false)) THEN
    RAISE EXCEPTION 'sem_permissao_indicador_cmv';
  END IF;
  IF p_inicio IS NULL OR p_fim IS NULL OR p_inicio > p_fim THEN
    RAISE EXCEPTION 'periodo_invalido';
  END IF;

  v_testes := public.pedidos_teste_ids();

  SELECT
    COALESCE(SUM(
      CASE
        WHEN e.tipo = 'cmv' AND NOT EXISTS (
          SELECT 1 FROM public.cmv_eventos x
           WHERE x.corrige = e.id AND x.tipo = 'cmv'
        ) THEN e.custo
        WHEN e.tipo = 'estorno' THEN e.custo
        ELSE 0
      END
    ), 0),
    COALESCE(SUM(CASE WHEN e.tipo = 'perda' THEN e.custo ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN e.tipo = 'venda' THEN e.valor ELSE 0 END), 0),
    COUNT(DISTINCT CASE WHEN e.tipo = 'cmv' THEN e.pedido_id END),
    BOOL_OR(e.tipo = 'cmv' AND e.status = 'parcial'),
    BOOL_OR(e.tipo = 'cmv' AND e.status = 'desconhecido'),
    BOOL_OR(e.tipo = 'cmv')
    INTO v_cmv, v_perdas, v_receita, v_pedidos,
         v_tem_parcial, v_tem_desconhecido, v_tem_evento
    FROM public.cmv_eventos e
   WHERE e.criado_em >= p_inicio::timestamptz
     AND e.criado_em < (p_fim + 1)::timestamptz
     AND NOT (e.pedido_id = ANY (v_testes));

  IF NOT COALESCE(v_tem_evento, false) THEN
    v_status := 'desconhecido';
  ELSIF COALESCE(v_tem_parcial, false) OR COALESCE(v_tem_desconhecido, false) THEN
    v_status := 'parcial';
  ELSE
    v_status := 'confirmado';
  END IF;

  RETURN jsonb_build_object(
    'cmv', CASE WHEN v_status = 'confirmado' THEN v_cmv ELSE NULL END,
    'cmv_parcial', v_cmv,
    'perdas', v_perdas,
    'receita', v_receita,
    'pedidos', v_pedidos,
    'status', v_status,
    'cmv_status', v_status,
    'excluidos_teste', to_jsonb(v_testes),
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim)
  );
END;
$$;

COMMENT ON FUNCTION public.cmv_apurado_periodo(date, date) IS
  'E02.12.4.1: CMV/perdas/receita para a DRE existente. Exclui pedidos de teste e não apresenta CMV confirmado com custo incompleto.';

COMMIT;

-- ============================================================================
-- REVERSÃO
-- 1. Parar de usar as RPCs de CMV e a alocação de reserva.
-- 2. Exportar cmv_eventos e reserva_lote_alocacao (histórico/rastreabilidade).
-- 3. DROP FUNCTION public.cmv_apurado_periodo(date, date);
-- 4. DROP FUNCTION public.cancelar_cmv_pedido(uuid, text, text, boolean, boolean);
-- 5. DROP FUNCTION public.reconhecer_cmv_pedido(uuid, text, text);
-- 6. DROP FUNCTION public.registrar_evento_cmv(...);
-- 7. DROP FUNCTION public.alocar_reserva_lote(uuid, uuid, integer, uuid);
-- 8. DROP TABLE public.cmv_eventos, public.reserva_lote_alocacao;
--    (somente se vazias ou exportadas)
-- NUNCA apagar eventos usados em relatório sem exportação prévia.
-- ============================================================================
