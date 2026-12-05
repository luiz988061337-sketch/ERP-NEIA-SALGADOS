-- E02.10.4 - encerramento administrativo das dez reservas historicas.
-- Pedidos #1013 a #1022, sem identidade fisica, aprovados pelo proprietario
-- em 05/12/2026 (complemento E02.10.4).
--
-- Executa SOMENTE na copia restaurada local isolada. Nao move estoque, nao
-- altera pedidos, pagamentos, itens, caixa, contas ou ledger. A reserva passa
-- de 'ativa' para 'cancelada' e a trilha da 0151 guarda motivo, responsavel,
-- evidencia e chave idempotente.
--
-- Idempotente: reexecutar devolve 'ja_reconciliada' sem escrever de novo.
-- Uso: psql -v ON_ERROR_STOP=1 -f este-arquivo
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'script exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;
END;
$$;

BEGIN;

CREATE TEMP TABLE _snapshot_e02104 ON COMMIT DROP AS
SELECT
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i) AS itens,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e) AS pagamentos,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c) AS caixa,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c) AS contas,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.conta_pagamento_eventos e) AS conta_eventos,
  (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade), '|' ORDER BY r.id))
     FROM public.reservas_estoque r) AS reservas_identidade,
  (SELECT count(*) FROM public.reservas_estoque WHERE status = 'ativa') AS ativas,
  (SELECT count(*) FROM public.reconciliacao_reservas_historicas) AS trilha;

DO $encerrar$
DECLARE
  v_admin  uuid;
  v_antes  record;
  v_r      record;
  v_saida  jsonb;
  v_n      integer := 0;
  v_processar integer;
  v_trilha integer;
  v_ativas integer;
BEGIN
  SELECT * INTO STRICT v_antes FROM _snapshot_e02104;

  SELECT user_id INTO v_admin
    FROM public.user_roles
   WHERE role = 'admin'
   ORDER BY id
   LIMIT 1;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'copia sem administrador autorizado';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  -- Conferencia previa: os dez pedidos existem, tem uma reserva cada, ela esta
  -- ativa ou ja encerrada pela propria 0151, e nunca tem identidade fisica.
  IF (
    SELECT count(*)
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1013 AND 1022
       AND r.produto_id IS NULL
       AND r.lote_id IS NULL
       AND r.status IN ('ativa', 'cancelada')
  ) <> 10 THEN
    RAISE EXCEPTION 'estado previo divergente: esperadas dez reservas sem identidade fisica';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1013 AND 1022
       AND (
         r.produto_id IS NOT NULL
         OR r.lote_id IS NOT NULL
         OR EXISTS (SELECT 1 FROM public.reserva_consumos c WHERE c.reserva_id = r.id)
         OR (r.status = 'ativa' AND EXISTS (
           SELECT 1 FROM public.estoque_movimentacoes m
            WHERE m.referencia_id = p.id AND m.referencia_tipo = 'pedido'
         ))
       )
  ) THEN
    RAISE EXCEPTION 'reserva com identidade fisica, consumo ou movimento: reconciliacao manual necessaria';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1013 AND 1022
       AND r.status = 'cancelada'
       AND NOT EXISTS (
         SELECT 1 FROM public.reconciliacao_reservas_historicas t
          WHERE t.reserva_id = r.id
       )
  ) THEN
    RAISE EXCEPTION 'reserva cancelada sem trilha da 0151; reconciliacao manual necessaria';
  END IF;

  SELECT count(*) INTO v_processar
    FROM public.pedidos p
    JOIN public.reservas_estoque r ON r.pedido_id = p.id
   WHERE p.numero BETWEEN 1013 AND 1022
     AND r.status = 'ativa';

  FOR v_r IN
    SELECT p.numero, r.id AS reserva_id
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1013 AND 1022
       AND r.status = 'ativa'
     ORDER BY p.numero
  LOOP
    v_saida := public.reconciliar_reserva_historica(
      v_r.reserva_id,
      format('Encerramento administrativo da reserva historica do pedido #%s. Pedido de teste declarado pelo proprietario em 05/12/2026; reserva sem produto, lote, consumo ou movimento fisico.', v_r.numero),
      md5('e02.10.4:reserva:' || v_r.reserva_id::text)::uuid,
      format('Conferencia local E02.10.4: pedido #%s, reserva %s ativa, produto/lote nulos, sem consumo e sem movimento. Decisao registrada no complemento E02.10.4.', v_r.numero, v_r.reserva_id)
    );

    IF coalesce(v_saida->>'status', '') NOT IN ('reconciliada', 'ja_reconciliada') THEN
      RAISE EXCEPTION 'reconciliacao rejeitada para o pedido #%: %', v_r.numero, v_saida;
    END IF;
    v_n := v_n + 1;
  END LOOP;

  IF v_n <> v_processar THEN
    RAISE EXCEPTION 'esperadas % reconciliacoes, executadas %', v_processar, v_n;
  END IF;

  SELECT count(*) INTO v_trilha
    FROM public.reconciliacao_reservas_historicas t
    JOIN public.pedidos p ON p.id = t.pedido_id
   WHERE p.numero BETWEEN 1013 AND 1022;
  IF v_trilha <> 10 THEN
    RAISE EXCEPTION 'trilha incompleta: % linhas para os dez pedidos', v_trilha;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reservas_estoque r
      JOIN public.pedidos p ON p.id = r.pedido_id
     WHERE p.numero BETWEEN 1013 AND 1022
       AND r.status <> 'cancelada'
  ) THEN
    RAISE EXCEPTION 'reserva dos dez pedidos nao ficou cancelada';
  END IF;

  SELECT count(*) INTO v_ativas FROM public.reservas_estoque WHERE status = 'ativa';
  IF v_ativas <> v_antes.ativas - v_processar THEN
    RAISE EXCEPTION 'contagem de reservas ativas divergente: antes %, processadas %, depois %', v_antes.ativas, v_processar, v_ativas;
  END IF;

  -- Nenhuma escrita fora da reserva e da trilha.
  IF (SELECT count(*) FROM public.estoque_mov) <> v_antes.mov
     OR (SELECT count(*) FROM public.estoque_movimentacoes) <> v_antes.movs
     OR (SELECT count(*) FROM public.reserva_consumos) <> v_antes.consumos THEN
    RAISE EXCEPTION 'movimento fisico ou consumo criado indevidamente';
  END IF;
  IF (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p)
       IS DISTINCT FROM v_antes.pedidos
     OR (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i)
       IS DISTINCT FROM v_antes.itens
     OR (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e)
       IS DISTINCT FROM v_antes.pagamentos
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c)
       IS DISTINCT FROM v_antes.caixa
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c)
       IS DISTINCT FROM v_antes.contas
     OR (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.conta_pagamento_eventos e)
       IS DISTINCT FROM v_antes.conta_eventos
     OR (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade), '|' ORDER BY r.id))
           FROM public.reservas_estoque r)
       IS DISTINCT FROM v_antes.reservas_identidade THEN
    RAISE EXCEPTION 'dado operacional ou financeiro alterado durante o encerramento';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.admin_logs WHERE acao = 'dez_reservas_historicas_encerradas'
  ) THEN
    INSERT INTO public.admin_logs (actor, acao, detalhe)
    VALUES (
      v_admin,
      'dez_reservas_historicas_encerradas',
      jsonb_build_object(
        'pedidos', jsonb_build_array(1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020, 1021, 1022),
        'reservas', v_n,
        'resultado', 'cancelada',
        'movimento_fisico', false,
        'movimento_financeiro', false,
        'decisao', 'complemento E02.10.4 de 05/12/2026',
        'observacao', 'historico preservado; reserva apenas encerrada'
      )::text
    );
  END IF;
END
$encerrar$;

COMMIT;

\echo E02104_DEZ_RESERVAS_ENCERRADAS_OK
