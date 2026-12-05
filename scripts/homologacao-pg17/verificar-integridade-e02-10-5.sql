-- E02.10.5 - verificação de integridade financeira e dos indicadores.
-- Somente leitura. Exige a cópia local isolada. Falha fechada se qualquer
-- invariante da etapa for violada.
--
-- Uso: psql -v ON_ERROR_STOP=1 -f este-arquivo
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'verificacao exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;
END;
$$;

DO $verifica$
DECLARE
  v_ped uuid;
  v_teste bigint;
  v_ativas bigint;
  v_consumos bigint;
  v_contas bigint;
  v_ledger bigint;
  v_trilha bigint;
  v_logs bigint;
  v_mov_pedido bigint;
  v_rpc bigint;
  v_nao_teste bigint;
BEGIN
  SELECT id INTO v_ped FROM public.pedidos WHERE numero = 1023;
  IF v_ped IS NULL THEN RAISE EXCEPTION 'FALHA: #1023 ausente'; END IF;

  SELECT count(*) INTO v_teste FROM public.registros_teste;
  IF v_teste <> 15 THEN
    RAISE EXCEPTION 'FALHA: esperadas 15 marcas de teste, encontradas %', v_teste;
  END IF;

  SELECT count(*) INTO v_nao_teste
    FROM public.pedidos p
   WHERE NOT public.pedido_e_registro_teste(p.id);
  IF v_nao_teste <> 0 THEN
    RAISE EXCEPTION 'FALHA: % pedido(s) existente(s) fora da marcação de teste', v_nao_teste;
  END IF;

  IF (SELECT status FROM public.pedidos WHERE id = v_ped) <> 'cancelado'
     OR (SELECT pagamento_status FROM public.pedidos WHERE id = v_ped) <> 'reembolsado' THEN
    RAISE EXCEPTION 'FALHA: #1023 deveria estar cancelado/reembolsado';
  END IF;

  SELECT count(*) INTO v_ativas
    FROM public.reservas_estoque r
   WHERE r.status = 'ativa' AND public.pedido_e_registro_teste(r.pedido_id);
  IF v_ativas <> 0 THEN
    RAISE EXCEPTION 'FALHA: % reserva(s) ativa(s) de pedido de teste', v_ativas;
  END IF;

  SELECT count(*) INTO v_consumos FROM public.reserva_consumos;
  IF v_consumos <> 0 THEN
    RAISE EXCEPTION 'FALHA: esperados zero consumos, encontrados %', v_consumos;
  END IF;

  SELECT count(*) INTO v_mov_pedido
    FROM public.estoque_movimentacoes m
   WHERE m.referencia_tipo = 'pedido'
      OR (m.referencia_tipo = 'reserva_estoque' AND m.referencia_id <> (
            SELECT id FROM public.reservas_estoque WHERE pedido_id = v_ped)
          AND m.tipo <> 'reserva');
  IF v_mov_pedido <> 0 THEN
    RAISE EXCEPTION 'FALHA: % movimento(s) físico(s) ligado(s) a pedido', v_mov_pedido;
  END IF;

  SELECT count(*) INTO v_contas
    FROM public.contas c
   WHERE c.pedido_id IS NOT NULL
     AND public.pedido_e_registro_teste(c.pedido_id);
  IF v_contas <> 0 THEN
    RAISE EXCEPTION 'FALHA: % conta(s) ligada(s) a pedido de teste', v_contas;
  END IF;

  SELECT coalesce(sum(CASE WHEN e.tipo = 'pagamento' THEN e.valor_centavos
                           ELSE -e.valor_centavos END), 0)
    INTO v_ledger
    FROM public.pedido_pagamento_eventos e
   WHERE e.pedido_id = v_ped;
  IF v_ledger <> 0 THEN
    RAISE EXCEPTION 'FALHA: ledger do #1023 deveria fechar em zero, encontrado %', v_ledger;
  END IF;

  SELECT count(*) INTO v_trilha
    FROM public.encerramentos_teste_reserva WHERE pedido_id = v_ped;
  IF v_trilha <> 1 THEN
    RAISE EXCEPTION 'FALHA: esperada 1 trilha de encerramento do #1023, encontrada %', v_trilha;
  END IF;

  SELECT count(*) INTO v_logs
    FROM public.admin_logs
   WHERE acao = 'pedido_teste_reserva_sem_proveniencia_encerrado';
  IF v_logs <> 1 THEN
    RAISE EXCEPTION 'FALHA: esperado 1 log de encerramento, encontrado %', v_logs;
  END IF;

  SELECT coalesce(array_length(public.pedidos_teste_ids(), 1), 0) INTO v_rpc;
  IF v_rpc <> 15 THEN
    RAISE EXCEPTION 'FALHA: pedidos_teste_ids deveria devolver 15 IDs, devolveu %', v_rpc;
  END IF;
END
$verifica$;

\echo E02105_INTEGRIDADE_OK
