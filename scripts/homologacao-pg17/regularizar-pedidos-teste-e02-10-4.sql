-- E02.10.4 - encerramento dos pedidos de teste #1018 a #1022 com
-- regularizacao financeira auditavel.
--
-- Decisao do proprietario (complemento de 05/12/2026): todos os pedidos
-- existentes sao de teste; nao ha vendas reais; o saldo de R$ 54,90 do #1022
-- nao e divida real.
--
-- O que este roteiro faz, na copia local isolada:
--   1. estorna integralmente, pela RPC oficial, cada recebimento dos cinco
--      pedidos (inclusive os R$ 40,00 parciais do #1022), com motivo e chave
--      idempotente proprios;
--   2. marca o pagamento como 'reembolsado' (saida sancionada pela 0094);
--   3. encerra o pedido como 'cancelado' com registro em
--      pedido_status_historico e liberacao validada das reservas;
--   4. confere que o ledger de cada pedido fecha em zero, sem tocar caixa,
--      contas, itens, estoque ou reservas.
--
-- Nao exclui historico, nao altera o ledger por UPDATE direto e nao executa
-- transacao financeira externa. Exige que as dez reservas historicas ja
-- tenham sido encerradas por encerrar-dez-reservas-e02-10-4.sql.
--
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

CREATE TEMP TABLE _snapshot_e02104_fin ON COMMIT DROP AS
SELECT
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i) AS itens,
  (SELECT md5(string_agg(concat_ws('~', p.id, p.numero, p.subtotal, p.taxa_entrega, p.desconto, p.total, p.cliente_nome, p.created_at), '|' ORDER BY p.numero))
     FROM public.pedidos p WHERE p.numero BETWEEN 1018 AND 1022) AS comercial,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c) AS caixa,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c) AS contas,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.conta_pagamento_eventos e) AS conta_eventos,
  (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
     FROM public.reservas_estoque r) AS reservas,
  (SELECT coalesce(sum(valor_centavos), 0) FROM public.pedido_pagamento_eventos e
    WHERE e.tipo = 'pagamento'
      AND e.pedido_id IN (SELECT id FROM public.pedidos WHERE numero BETWEEN 1018 AND 1022)) AS recebido,
  (SELECT coalesce(sum(valor_centavos), 0) FROM public.pedido_pagamento_eventos e
    WHERE e.tipo = 'estorno'
      AND e.pedido_id IN (SELECT id FROM public.pedidos WHERE numero BETWEEN 1018 AND 1022)) AS estornado;

DO $regulariza$
DECLARE
  v_admin  uuid;
  v_antes  record;
  v_ped    record;
  v_ev     record;
  v_saida  jsonb;
  v_resta  bigint;
  v_lib    jsonb;
  v_recebido bigint;
  v_estornado bigint;
BEGIN
  SELECT * INTO STRICT v_antes FROM _snapshot_e02104_fin;

  SELECT user_id INTO v_admin
    FROM public.user_roles
   WHERE role = 'admin'
   ORDER BY id
   LIMIT 1;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'copia sem administrador autorizado';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  IF NOT neia_operacao.tem_capacidade(v_admin, 'executar_financeiro') THEN
    RAISE EXCEPTION 'administrador sem capacidade executar_financeiro';
  END IF;

  -- Estado previo: os cinco existem e as reservas ja foram encerradas pela 0151.
  IF (SELECT count(*) FROM public.pedidos WHERE numero BETWEEN 1018 AND 1022) <> 5 THEN
    RAISE EXCEPTION 'pedidos de teste ausentes';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1018 AND 1022
       AND r.status = 'ativa'
  ) THEN
    RAISE EXCEPTION 'ha reserva ativa nos pedidos de teste; executar antes o encerramento das dez reservas historicas';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1018 AND 1022
       AND r.status = 'cancelada'
       AND NOT EXISTS (SELECT 1 FROM public.reconciliacao_reservas_historicas t WHERE t.reserva_id = r.id)
  ) THEN
    RAISE EXCEPTION 'reserva cancelada sem trilha da 0151; reconciliacao manual necessaria';
  END IF;

  -- 1. Estorno integral de cada recebimento ainda nao estornado.
  FOR v_ev IN
    SELECT e.id AS evento_id, e.pedido_id, p.numero, e.valor_centavos,
           coalesce((
             SELECT sum(x.valor_centavos)
               FROM public.pedido_pagamento_eventos x
              WHERE x.tipo = 'estorno' AND x.pagamento_id = e.id
           ), 0) AS estornado
      FROM public.pedido_pagamento_eventos e
      JOIN public.pedidos p ON p.id = e.pedido_id
     WHERE e.tipo = 'pagamento'
       AND p.numero BETWEEN 1018 AND 1022
     ORDER BY p.numero, e.created_at, e.id
  LOOP
    v_resta := v_ev.valor_centavos - v_ev.estornado;
    IF v_resta > 0 THEN
      v_saida := public.estornar_pagamento_pedido(
        v_ev.evento_id,
        v_resta,
        format('E02.10.4 - regularizacao de dado de teste do pedido #%s, aprovada pelo proprietario em 05/12/2026; estorno integral do valor recebido, sem transacao financeira externa.', v_ev.numero),
        'e02.10.4:estorno:' || v_ev.pedido_id::text || ':' || v_ev.evento_id::text
      );
      IF coalesce(v_saida->>'status', '') NOT IN ('estornado', 'repetido') THEN
        RAISE EXCEPTION 'estorno rejeitado no pedido #%: %', v_ev.numero, v_saida;
      END IF;
    END IF;
  END LOOP;

  -- 2. Pagamento reembolsado (saida sancionada pela 0094).
  UPDATE public.pedidos
     SET pagamento_status = 'reembolsado'
   WHERE numero BETWEEN 1018 AND 1022
     AND pagamento_status IS DISTINCT FROM 'reembolsado';

  -- 3. Encerramento do pedido com historico e liberacao validada.
  FOR v_ped IN
    SELECT id, numero, status
      FROM public.pedidos
     WHERE numero BETWEEN 1018 AND 1022
     ORDER BY numero
  LOOP
    IF v_ped.status <> 'cancelado' THEN
      UPDATE public.pedidos
         SET status = 'cancelado'
       WHERE id = v_ped.id
         AND status = v_ped.status;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'status do pedido #% mudou durante o encerramento', v_ped.numero;
      END IF;

      -- A 0151 ja encerrou as reservas historicas destes pedidos, com trilha.
      -- Nesse caso nao ha reserva a liberar e a chamada de liberacao recusaria
      -- a reserva 'cancelada' sem identidade fisica (indeterminada por desenho).
      -- So chama a liberacao quando existe reserva ativa remanescente.
      IF EXISTS (
        SELECT 1 FROM public.reservas_estoque
         WHERE pedido_id = v_ped.id AND status = 'ativa'
      ) THEN
        v_lib := public.liberar_pedido_atomico(v_ped.id);
        IF coalesce(v_lib->>'status', '') NOT IN ('liberado', 'ja_liberado') THEN
          RAISE EXCEPTION 'liberacao nao concluida no pedido #%: %', v_ped.numero, v_lib;
        END IF;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.pedido_status_historico h
         WHERE h.pedido_id = v_ped.id
           AND h.para_status = 'cancelado'
           AND h.motivo LIKE 'E02.10.4:%'
      ) THEN
        INSERT INTO public.pedido_status_historico (pedido_id, de_status, para_status, actor, motivo)
        VALUES (
          v_ped.id,
          v_ped.status,
          'cancelado',
          v_admin,
          format('E02.10.4: encerramento de pedido de teste #%s com estorno integral, aprovado pelo proprietario em 05/12/2026.', v_ped.numero)
        );
      END IF;
    END IF;
  END LOOP;

  -- 4. Conferencias finais.
  IF EXISTS (
    SELECT 1 FROM public.pedidos
     WHERE numero BETWEEN 1018 AND 1022
       AND (status <> 'cancelado' OR pagamento_status <> 'reembolsado')
  ) THEN
    RAISE EXCEPTION 'pedido de teste nao ficou encerrado e reembolsado';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.pedidos p
      JOIN public.reservas_estoque r ON r.pedido_id = p.id
     WHERE p.numero BETWEEN 1018 AND 1022
       AND r.status = 'ativa'
  ) THEN
    RAISE EXCEPTION 'reserva ativa remanescente nos pedidos de teste';
  END IF;

  FOR v_ped IN
    SELECT p.id, p.numero,
           coalesce(sum(CASE WHEN e.tipo = 'pagamento' THEN e.valor_centavos ELSE -e.valor_centavos END), 0) AS saldo
      FROM public.pedidos p
      LEFT JOIN public.pedido_pagamento_eventos e ON e.pedido_id = p.id
     WHERE p.numero BETWEEN 1018 AND 1022
     GROUP BY p.id, p.numero
     ORDER BY p.numero
  LOOP
    IF v_ped.saldo <> 0 THEN
      RAISE EXCEPTION 'ledger do pedido #% nao fechou em zero: %', v_ped.numero, v_ped.saldo;
    END IF;
  END LOOP;

  SELECT coalesce(sum(valor_centavos), 0) INTO v_recebido
    FROM public.pedido_pagamento_eventos e
   WHERE e.tipo = 'pagamento'
     AND e.pedido_id IN (SELECT id FROM public.pedidos WHERE numero BETWEEN 1018 AND 1022);
  SELECT coalesce(sum(valor_centavos), 0) INTO v_estornado
    FROM public.pedido_pagamento_eventos e
   WHERE e.tipo = 'estorno'
     AND e.pedido_id IN (SELECT id FROM public.pedidos WHERE numero BETWEEN 1018 AND 1022);
  IF v_recebido <> v_antes.recebido OR v_estornado <> v_antes.recebido THEN
    RAISE EXCEPTION 'conferencia de estorno divergente: recebido antes %, recebido agora %, estornado %',
      v_antes.recebido, v_recebido, v_estornado;
  END IF;

  IF (SELECT count(*) FROM public.estoque_mov) <> v_antes.mov
     OR (SELECT count(*) FROM public.estoque_movimentacoes) <> v_antes.movs
     OR (SELECT count(*) FROM public.reserva_consumos) <> v_antes.consumos THEN
    RAISE EXCEPTION 'movimento fisico ou consumo criado indevidamente';
  END IF;
  IF (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i)
       IS DISTINCT FROM v_antes.itens
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c)
       IS DISTINCT FROM v_antes.caixa
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c)
       IS DISTINCT FROM v_antes.contas
     OR (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.conta_pagamento_eventos e)
       IS DISTINCT FROM v_antes.conta_eventos
     OR (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
           FROM public.reservas_estoque r)
       IS DISTINCT FROM v_antes.reservas
     OR (SELECT md5(string_agg(concat_ws('~', p.id, p.numero, p.subtotal, p.taxa_entrega, p.desconto, p.total, p.cliente_nome, p.created_at), '|' ORDER BY p.numero))
           FROM public.pedidos p WHERE p.numero BETWEEN 1018 AND 1022)
       IS DISTINCT FROM v_antes.comercial THEN
    RAISE EXCEPTION 'dado comercial, fisico ou financeiro alterado indevidamente';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.admin_logs WHERE acao = 'pedidos_teste_1018_1022_encerrados'
  ) THEN
    INSERT INTO public.admin_logs (actor, acao, detalhe)
    VALUES (
      v_admin,
      'pedidos_teste_1018_1022_encerrados',
      jsonb_build_object(
        'pedidos', jsonb_build_array(1018, 1019, 1020, 1021, 1022),
        'recebido_centavos', v_recebido,
        'estornado_centavos', v_estornado,
        'saldo_final_centavos', 0,
        'saldo_1022', 'R$ 54,90 nao recebido e sem divida real',
        'resultado', 'cancelado + reembolsado',
        'movimento_fisico', false,
        'decisao', 'complemento E02.10.4 de 05/12/2026'
      )::text
    );
  END IF;
END
$regulariza$;

COMMIT;

\echo E02104_PEDIDOS_TESTE_1018_1022_ENCERRADOS_OK
