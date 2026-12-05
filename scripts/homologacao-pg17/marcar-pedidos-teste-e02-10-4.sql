-- E02.10.4 - marca os pedidos de teste #1013 a #1023 na trilha da 0152.
-- Nao apaga historico, nao altera pedidos, itens, pagamentos, ledger, caixa,
-- contas, estoque ou reservas. Apenas registra a decisao do proprietario.
--
-- Idempotente: reexecutar devolve 'ja_marcado' sem duplicar linha.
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

CREATE TEMP TABLE _snapshot_e02104_teste ON COMMIT DROP AS
SELECT
  (SELECT count(*) FROM public.estoque_mov) AS mov,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movs,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos,
  (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p) AS pedidos,
  (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i) AS itens,
  (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e) AS pagamentos,
  (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
     FROM public.reservas_estoque r) AS reservas,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c) AS caixa,
  (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c) AS contas;

DO $marcar$
DECLARE
  v_admin uuid;
  v_antes record;
  v_ped   record;
  v_saida jsonb;
  v_n     integer := 0;
  v_total integer;
  v_marcados integer;
  v_alvos integer[] := ARRAY[
    1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020, 1021, 1022, 1023,
    2147000301, 2147000302, 2147000321, 2147000322
  ];
BEGIN
  SELECT * INTO STRICT v_antes FROM _snapshot_e02104_teste;

  SELECT user_id INTO v_admin
    FROM public.user_roles
   WHERE role = 'admin'
   ORDER BY id
   LIMIT 1;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'copia sem administrador autorizado';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  SELECT count(*) INTO v_total FROM public.pedidos WHERE numero = ANY(v_alvos);
  IF v_total <> array_length(v_alvos, 1) THEN
    RAISE EXCEPTION 'esperados % pedidos de teste, encontrados %', array_length(v_alvos, 1), v_total;
  END IF;

  FOR v_ped IN
    SELECT id, numero
      FROM public.pedidos
     WHERE numero = ANY(v_alvos)
     ORDER BY numero
  LOOP
    v_saida := public.marcar_pedido_teste(
      v_ped.id,
      format('Pedido #%s declarado dado de teste pelo proprietario em 05/12/2026 (complemento E02.10.4); nao representa venda, receita ou divida real.', v_ped.numero),
      format('Conferencia local: pedido #%s do lote de homologacao, sem venda real declarada. Marcar para exclusao dos futuros indicadores reais de vendas, financeiro e estoque.', v_ped.numero),
      md5('e02.10.4:teste:pedido:' || v_ped.id::text)::uuid
    );
    IF coalesce(v_saida->>'status', '') NOT IN ('marcado', 'ja_marcado') THEN
      RAISE EXCEPTION 'marcacao rejeitada no pedido #%: %', v_ped.numero, v_saida;
    END IF;
    v_n := v_n + 1;
  END LOOP;

  IF v_n <> array_length(v_alvos, 1) THEN
    RAISE EXCEPTION 'esperadas % marcacoes, executadas %', array_length(v_alvos, 1), v_n;
  END IF;

  SELECT count(*) INTO v_marcados FROM public.registros_teste t
    JOIN public.pedidos p ON p.id = t.pedido_id
   WHERE p.numero = ANY(v_alvos);
  IF v_marcados <> array_length(v_alvos, 1) THEN
    RAISE EXCEPTION 'registros de teste incompletos: %', v_marcados;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.pedidos p
     WHERE p.numero = ANY(v_alvos)
       AND NOT public.pedido_e_registro_teste(p.id)
  ) THEN
    RAISE EXCEPTION 'pedido de teste sem marcacao ativa';
  END IF;

  IF public.pedido_e_registro_teste('00000000-0000-4000-8000-00000000dead'::uuid) THEN
    RAISE EXCEPTION 'helper classificou pedido inexistente como teste';
  END IF;

  -- Nenhuma escrita operacional ou financeira.
  IF (SELECT count(*) FROM public.estoque_mov) <> v_antes.mov
     OR (SELECT count(*) FROM public.estoque_movimentacoes) <> v_antes.movs
     OR (SELECT count(*) FROM public.reserva_consumos) <> v_antes.consumos THEN
    RAISE EXCEPTION 'movimento fisico ou consumo alterado pela marcacao';
  END IF;
  IF (SELECT md5(string_agg(p::text, '|' ORDER BY p.id)) FROM public.pedidos p)
       IS DISTINCT FROM v_antes.pedidos
     OR (SELECT md5(string_agg(i::text, '|' ORDER BY i.id)) FROM public.pedido_itens i)
       IS DISTINCT FROM v_antes.itens
     OR (SELECT md5(string_agg(e::text, '|' ORDER BY e.id)) FROM public.pedido_pagamento_eventos e)
       IS DISTINCT FROM v_antes.pagamentos
     OR (SELECT md5(string_agg(concat_ws('~', r.id, r.pedido_id, r.produto_id, r.lote_id, r.quantidade, r.status), '|' ORDER BY r.id))
           FROM public.reservas_estoque r)
       IS DISTINCT FROM v_antes.reservas
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.caixa_sessoes c)
       IS DISTINCT FROM v_antes.caixa
     OR (SELECT md5(string_agg(c::text, '|' ORDER BY c.id)) FROM public.contas c)
       IS DISTINCT FROM v_antes.contas THEN
    RAISE EXCEPTION 'dado operacional ou financeiro alterado pela marcacao';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.admin_logs WHERE acao = 'registros_teste_1013_1023_marcados'
  ) THEN
    INSERT INTO public.admin_logs (actor, acao, detalhe)
    VALUES (
      v_admin,
      'registros_teste_1013_1023_marcados',
      jsonb_build_object(
        'pedidos', to_jsonb(v_alvos),
        'total', array_length(v_alvos, 1),
        'efeito', 'excluir dos futuros indicadores reais',
        'decisao', 'complemento E02.10.4 de 05/12/2026',
        'lote_homologacao_central', jsonb_build_array(2147000301, 2147000302, 2147000321, 2147000322)
      )::text
    );
  END IF;
END
$marcar$;

COMMIT;

\echo E02104_REGISTROS_TESTE_MARCADOS_OK
