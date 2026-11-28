-- Stub da criação atômica (0095/0143) apenas para o ensaio da 0144.
-- Reproduz a assinatura real de quatro argumentos e o retorno canônico.
CREATE OR REPLACE FUNCTION public.criar_pedido_com_reserva(
  p_id uuid, p_canal text, p_dados jsonb, p_itens jsonb
)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  v_total numeric(10,2);
  v_numero text;
  v_item jsonb;
BEGIN
  IF p_id IS NULL OR jsonb_typeof(p_dados) <> 'object' OR jsonb_typeof(p_itens) <> 'array' THEN
    RETURN jsonb_build_object('status', 'entrada_invalida');
  END IF;
  IF jsonb_array_length(p_itens) = 0 THEN
    RETURN jsonb_build_object('status', 'itens_invalidos', 'motivo', 'vazio');
  END IF;

  IF EXISTS (SELECT 1 FROM public.pedidos WHERE id = p_id) THEN
    SELECT total, numero INTO v_total, v_numero FROM public.pedidos WHERE id = p_id;
    RETURN jsonb_build_object(
      'status', 'ja_criado', 'pedido_id', p_id, 'numero', v_numero, 'total', v_total
    );
  END IF;

  v_total := COALESCE(NULLIF(p_dados ->> 'total', '')::numeric, 0);
  v_numero := 'PDV-' || upper(substr(p_id::text, 1, 8));

  INSERT INTO public.pedidos (
    id, numero, user_id, cliente_nome, telefone, endereco, bairro, cidade,
    tipo_entrega, status, forma_pagamento, pagamento_modalidade,
    pagamento_status, pagamento_em, subtotal, taxa_entrega, desconto, total,
    observacoes, agendado_para
  ) VALUES (
    p_id, v_numero, auth.uid(), p_dados ->> 'cliente_nome', p_dados ->> 'telefone',
    p_dados ->> 'endereco', '-', '-',
    lower(COALESCE(p_dados ->> 'tipo_entrega', 'retirada')), 'recebido',
    p_dados ->> 'forma_pagamento', 'online', 'pendente', NULL,
    v_total, 0, COALESCE(NULLIF(p_dados ->> 'desconto_manual', '')::numeric, 0), v_total,
    COALESCE(p_dados ->> 'observacoes', ''), NULLIF(p_dados ->> 'agendado_para', '')::timestamptz
  );

  FOR v_item IN SELECT valor FROM jsonb_array_elements(p_itens) AS e(valor) LOOP
    INSERT INTO public.pedido_itens (pedido_id, produto_id, nome, preco_unitario, quantidade)
    VALUES (
      p_id,
      NULLIF(v_item ->> 'produto_id', '')::uuid,
      COALESCE(v_item ->> 'nome', 'Item'),
      COALESCE(NULLIF(v_item ->> 'preco', '')::numeric, v_total),
      COALESCE(NULLIF(v_item ->> 'quantidade', '')::integer, 1)
    );
  END LOOP;

  INSERT INTO public.pedido_status_historico (pedido_id, de_status, para_status, motivo)
  VALUES (p_id, NULL, 'recebido', 'criacao_atomica:' || lower(COALESCE(p_canal, '')));

  RETURN jsonb_build_object(
    'status', 'criado', 'pedido_id', p_id, 'numero', v_numero, 'total', v_total
  );
END;
$$;

-- Trigger legado da 0106: confirma por ledger quando o pedido é marcado pago.
-- Serve para provar que a 0144 não gera evento suplementar.
CREATE OR REPLACE FUNCTION public.registrar_pagamento_pedido_status_ledger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_pago bigint;
  v_total bigint;
  v_saldo bigint;
BEGIN
  IF NEW.pagamento_status <> 'pago' OR
     (TG_OP = 'UPDATE' AND OLD.pagamento_status = 'pago') THEN
    RETURN NEW;
  END IF;
  v_total := round(NEW.total * 100)::bigint;
  IF v_total <= 0 THEN RAISE EXCEPTION 'valor_pedido_invalido_para_pagamento'; END IF;
  SELECT COALESCE(sum(CASE WHEN tipo = 'pagamento' THEN valor_centavos ELSE -valor_centavos END), 0)
    INTO v_pago FROM public.pedido_pagamento_eventos WHERE pedido_id = NEW.id;
  IF v_pago < 0 OR v_pago > v_total THEN RAISE EXCEPTION 'ledger_pedido_inconsistente'; END IF;
  v_saldo := v_total - v_pago;
  IF v_saldo > 0 THEN
    INSERT INTO public.pedido_pagamento_eventos
      (pedido_id, tipo, valor_centavos, forma_pagamento, chave_idempotencia, actor, created_at)
    VALUES (NEW.id, 'pagamento', v_saldo, COALESCE(NEW.forma_pagamento::text, 'outro'),
      'pedido:confirmacao:' || NEW.id::text, auth.uid(), COALESCE(NEW.pagamento_em, now()))
    ON CONFLICT (chave_idempotencia) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pedidos_pagamento_ledger_trg ON public.pedidos;
CREATE TRIGGER pedidos_pagamento_ledger_trg
  AFTER INSERT OR UPDATE OF pagamento_status, pagamento_em, total, forma_pagamento ON public.pedidos
  FOR EACH ROW EXECUTE FUNCTION public.registrar_pagamento_pedido_status_ledger();
