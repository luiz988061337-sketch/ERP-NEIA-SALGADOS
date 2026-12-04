\set ON_ERROR_STOP on
-- Ensaio estrutural sem dados de clientes. As duas funções de consumo são as
-- definições exatas lidas em homologação, com hashes verificados pelo runner.
DO $$
DECLARE
  v_produto uuid := 'e0210000-0000-0000-0000-000000000001';
  v_pedido uuid := 'e0210000-0000-0000-0000-000000000002';
  v_proximo uuid := 'e0210000-0000-0000-0000-000000000003';
  v_posterior uuid := 'e0210000-0000-0000-0000-000000000004';
  v_vencido uuid := 'e0210000-0000-0000-0000-000000000005';
  v_sem_validade uuid := 'e0210000-0000-0000-0000-000000000006';
  v_cons1 uuid := 'e0210000-0000-0000-0000-000000000007';
  v_cons2 uuid := 'e0210000-0000-0000-0000-000000000008';
  v_cons3 uuid := 'e0210000-0000-0000-0000-000000000009';
  v_reserva uuid;
  v_r jsonb;
BEGIN
  UPDATE public.reserva_proveniencia_config SET controlado=true WHERE id;
  INSERT INTO public.produtos(id,nome,estoque) VALUES(v_produto,'E02.10 produto de ensaio',100);
  INSERT INTO public.lotes(id,produto_id,restante,validade,created_at) VALUES
    (v_posterior,v_produto,65,current_date+10,now()-interval '5 days'),
    (v_proximo,v_produto,30,current_date+2,now()),
    (v_vencido,v_produto,500,current_date-1,now()-interval '20 days'),
    (v_sem_validade,v_produto,5,NULL,now()-interval '30 days');
  INSERT INTO public.pedidos(id,user_id,status,agendado_para)
  VALUES(v_pedido,auth.uid(),'recebido',now()+interval '2 days');
  INSERT INTO public.pedido_itens(pedido_id,produto_id,quantidade) VALUES(v_pedido,v_produto,90);

  v_r := public.reservar_pedido_atomico(v_pedido);
  PERFORM public.test_assert(v_r->>'status'='reservado','pedido agendado reservado: '||v_r::text);
  PERFORM public.test_assert((SELECT estoque FROM public.produtos WHERE id=v_produto)=10,'débito lógico na reserva');
  PERFORM public.test_assert((SELECT sum(restante) FROM public.lotes WHERE produto_id=v_produto)=600,'reserva sem baixa física');
  SELECT id INTO STRICT v_reserva FROM public.reservas_estoque WHERE pedido_id=v_pedido;

  v_r := public.registrar_consumo_reserva(v_reserva,15,v_cons1,v_produto,'E02.10 FEFO parcial');
  PERFORM public.test_assert(v_r->>'status'='consumido','consumo parcial: '||v_r::text);
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_proximo)=15,'primeiro lote é o de validade mais próxima, ainda parcial');
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_posterior)=65,'lote mais antigo na fabricação não antecede a validade menor');

  v_r := public.registrar_consumo_reserva(v_reserva,35,v_cons2,v_produto,'E02.10 FEFO distribuído');
  PERFORM public.test_assert(v_r->>'status'='consumido','consumo distribuído: '||v_r::text);
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_proximo)=0,'primeiro lote foi esgotado');
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_posterior)=45,'segundo lote fornece somente o restante');
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_vencido)=500,'lote vencido intacto');
  PERFORM public.test_assert((SELECT restante FROM public.lotes WHERE id=v_sem_validade)=5,'lote sem validade depois dos lotes com data');
  PERFORM public.test_assert((SELECT estoque FROM public.produtos WHERE id=v_produto)=10,'consumo não debita novamente o saldo comercial');
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.estoque_movimentacoes WHERE produto_id=v_produto AND referencia_tipo='reserva_consumo')=3,
    'três movimentos físicos identificados por lote');

  v_r := public.registrar_consumo_reserva(v_reserva,35,v_cons2,v_produto,'E02.10 FEFO distribuído');
  PERFORM public.test_assert(v_r->>'status'='ja_registrado','mesma chave evita dupla baixa: '||v_r::text);
  PERFORM public.test_assert((SELECT count(*) FROM public.reserva_consumos WHERE reserva_id=v_reserva)=2,'replay não gera novo consumo');

  -- O lote remanescente vence antes da retirada e o saldo em lote sem
  -- validade não cobre o pedido. O contador comercial não autoriza consumo.
  UPDATE public.lotes SET validade=current_date-1 WHERE id=v_posterior;
  v_r := public.registrar_consumo_reserva(v_reserva,6,v_cons3,v_produto,'E02.10 validade vencida');
  PERFORM public.test_assert(v_r->>'status'='lotes_insuficientes','bloqueia retirada com saldo físico elegível insuficiente: '||v_r::text);
  PERFORM public.test_assert((SELECT count(*) FROM public.reserva_consumos WHERE reserva_id=v_reserva)=2,'recusa sem consumo parcial');

  UPDATE public.pedidos SET status='cancelado' WHERE id=v_pedido;
  v_r := public.liberar_pedido_atomico(v_pedido);
  PERFORM public.test_assert(v_r->>'status'='liberado','libera o restante do agendado após retirada: '||v_r::text);
  PERFORM public.test_assert((SELECT estoque FROM public.produtos WHERE id=v_produto)=50,'devolve somente as 40 unidades ainda reservadas');
  v_r := public.liberar_pedido_atomico(v_pedido);
  PERFORM public.test_assert(v_r->>'status'='ja_liberado','replay de cancelamento: '||v_r::text);
  PERFORM public.test_assert((SELECT estoque FROM public.produtos WHERE id=v_produto)=50,'nenhuma devolução duplicada');
END;
$$;

\echo E02_10_FEFO_OK
