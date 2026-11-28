-- Ensaio comportamental da 0145: criar pedido pendente não é recebimento.
-- Executado somente em cluster PostgreSQL 17 descartável, fora do ERP.
-- Nenhuma linha desta minuta é aplicada a homologação ou produção.

INSERT INTO public.caixa_sessoes (id, status, responsavel, aberta_em)
VALUES
  ('dddddddd-0000-0000-0000-000000000001'::uuid, 'aberta', auth.uid(), now()),
  ('dddddddd-0000-0000-0000-000000000002'::uuid, 'fechada', auth.uid(), now());

-- 1. R$ 94,90 na retirada: pedido pendente, zero evento e nenhuma sessão.
CREATE TEMP TABLE r0145_pendente AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000001'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Retirada', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90,
    'modo_recebimento', 'retirada',
    'observacoes', 'pagar na retirada: dinheiro; saldo R$ 94,90'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  '[]'::jsonb,
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_pendente;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'criação pendente: ' || r::text);
  PERFORM public.test_assert(r ->> 'modo_recebimento' = 'retirada', 'modo retirada devolvido');
  PERFORM public.test_assert(r ->> 'valor_recebido_centavos' = '0', 'nenhum valor recebido');
  PERFORM public.test_assert(r ->> 'saldo_centavos' = '9490', 'saldo de 9490');
  PERFORM public.test_assert(jsonb_array_length(r -> 'pagamentos') = 0, 'nenhuma linha de pagamento');
  PERFORM public.test_assert(
    (SELECT pagamento_status FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid) = 'pendente',
    'pedido nasce pendente'
  );
  PERFORM public.test_assert(
    (SELECT forma_pagamento FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid) = 'dinheiro',
    'forma prevista preservada'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid) = 0,
    'nenhum evento financeiro'
  );
END;
$$;

-- 2. Adiantamento parcial com duas formas efetivas, caixa fechado e sem evento
--    de retirada. O pedido continua pendente com saldo de R$ 34,90.
CREATE TEMP TABLE r0145_parcial AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000002'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Parcial', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(
    jsonb_build_object(
      'meio', 'pix', 'valor_centavos', 4000, 'confirmado', true
    ),
    jsonb_build_object(
      'meio', 'credito', 'valor_centavos', 2000, 'confirmado', true
    )
  ),
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_parcial;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'parcial criado: ' || r::text);
  PERFORM public.test_assert(r ->> 'valor_recebido_centavos' = '6000', 'R$ 60,00 recebidos');
  PERFORM public.test_assert(r ->> 'saldo_centavos' = '3490', 'R$ 34,90 restantes');
  PERFORM public.test_assert(
    (SELECT pagamento_status FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid) = 'pendente',
    'parcial não quita o pedido'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid) = 2,
    'duas linhas efetivas viram dois eventos'
  );
  PERFORM public.test_assert(
    (SELECT COALESCE(sum(valor_centavos), 0) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid) = 6000,
    'ledger soma exatamente o recebido'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid
        AND chave_idempotencia IN (
          'pdv:eeeeeeee-0000-0000-0000-000000000002:1',
          'pdv:eeeeeeee-0000-0000-0000-000000000002:2'
        )) = 2,
    'chaves estáveis e distintas por linha'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid
        AND caixa_sessao_id IS NOT NULL) = 0,
    'Pix/crédito não movimentam o caixa'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid
        AND chave_idempotencia LIKE 'pedido:confirmacao:%') = 0,
    'trigger legada não duplicou o parcial'
  );
END;
$$;

-- 3. Repetição idêntica: nenhum pedido novo e nenhum evento novo.
CREATE TEMP TABLE r0145_repetido AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000002'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Parcial', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(
    jsonb_build_object(
      'meio', 'pix', 'valor_centavos', 4000, 'confirmado', true
    ),
    jsonb_build_object(
      'meio', 'credito', 'valor_centavos', 2000, 'confirmado', true
    )
  ),
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_repetido;
  PERFORM public.test_assert(r ->> 'status' = 'ja_criado', 'reenvio devolve ja_criado: ' || r::text);
  PERFORM public.test_assert(r -> 'pagamentos' -> 0 ->> 'status' = 'repetido', 'linha 1 repetida');
  PERFORM public.test_assert(r -> 'pagamentos' -> 1 ->> 'status' = 'repetido', 'linha 2 repetida');
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000002'::uuid) = 2,
    'reenvio não duplicou evento'
  );
END;
$$;

-- 4. Dinheiro parcial com caixa aberto: evento vinculado, troco separado e
--    saldo pendente. O valor entregue nunca entra como receita.
CREATE TEMP TABLE r0145_dinheiro AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000003'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Dinheiro parcial', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 5000, 'valor_entregue_centavos', 6000
  )),
  'dddddddd-0000-0000-0000-000000000001'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_dinheiro;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'dinheiro parcial criado: ' || r::text);
  PERFORM public.test_assert(r ->> 'saldo_centavos' = '4490', 'saldo de 4490');
  PERFORM public.test_assert(
    (SELECT pagamento_status FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000003'::uuid) = 'pendente',
    'recebimento parcial não quita'
  );
  PERFORM public.test_assert(
    (SELECT troco_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000003'::uuid) = 1000,
    'troco de 1000 gravado uma vez'
  );
  PERFORM public.test_assert(
    (SELECT valor_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000003'::uuid) = 5000,
    'líquido 5000'
  );
  PERFORM public.test_assert(
    (SELECT caixa_sessao_id FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000003'::uuid)
      = 'dddddddd-0000-0000-0000-000000000001'::uuid,
    'sessão vinculada somente ao recebimento'
  );
END;
$$;

-- 5. Receber com dinheiro e caixa fechado continua recusado antes da criação.
CREATE TEMP TABLE r0145_sem_caixa AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000004'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Sem caixa', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 9490, 'valor_entregue_centavos', 10000
  )),
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_sem_caixa;
  PERFORM public.test_assert(r ->> 'status' = 'caixa_fechado', 'caixa fechado recusado: ' || r::text);
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000004'::uuid),
    'nenhum pedido criado sem caixa para dinheiro'
  );
END;
$$;

-- 6. Soma acima do total é recusada mesmo no modo retirada.
CREATE TEMP TABLE r0145_acima AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000005'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Acima', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'pix', 'valor_centavos', 10000, 'confirmado', true
  )),
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_acima;
  PERFORM public.test_assert(r ->> 'status' = 'soma_pagamentos_divergente', 'soma excedente recusada: ' || r::text);
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos
      WHERE id = 'eeeeeeee-0000-0000-0000-000000000005'::uuid),
    'transação desfeita por completo'
  );
END;
$$;

-- 7. Modo desconhecido e linha sem confirmação efetiva são recusados.
CREATE TEMP TABLE r0145_modo AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000006'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Modo', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 94.90,
    'modo_recebimento', 'desconhecido'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  '[]'::jsonb,
  NULL::uuid
) AS resp;

CREATE TEMP TABLE r0145_sem_confirmacao AS
SELECT public.registrar_venda_pdv_atomica(
  'eeeeeeee-0000-0000-0000-000000000007'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Sem confirmação', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 94.90,
    'modo_recebimento', 'retirada'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'ffffffff-0000-0000-0000-000000000001'::uuid,
    'nome', 'Kit Reunião', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'pix', 'valor_centavos', 4000, 'confirmado', false
  )),
  NULL::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r0145_modo;
  PERFORM public.test_assert(r ->> 'status' = 'modo_recebimento_invalido', 'modo inválido recusado: ' || r::text);
  SELECT resp INTO r FROM r0145_sem_confirmacao;
  PERFORM public.test_assert(r ->> 'status' = 'confirmacao_efetiva_requerida', 'Pix sem confirmação recusado: ' || r::text);
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos
      WHERE id IN (
        'eeeeeeee-0000-0000-0000-000000000006'::uuid,
        'eeeeeeee-0000-0000-0000-000000000007'::uuid
      )),
    'recusas não criaram pedido'
  );
END;
$$;

SELECT '0145_OK' AS marcador;
