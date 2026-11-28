-- Ensaio comportamental da 0144 sobre o contrato da 0142 e o trigger da 0106.
CREATE OR REPLACE FUNCTION public.test_assert(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'ASSERT: %', p_mensagem;
  END IF;
END;
$$;

INSERT INTO public.caixa_sessoes (id, status, responsavel, aberta_em)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'aberta', auth.uid(), now()),
  ('aaaaaaaa-0000-0000-0000-000000000002'::uuid, 'aberta', auth.uid(), now());

-- 1. Dinheiro com caixa aberto: pedido nasce pendente, ledger é quitado pela
--    RPC canônica, troco é separado e o trigger legado não duplica.
CREATE TEMP TABLE r_dinheiro AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000001'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90, 'observacoes', 'ensaio'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 9490, 'valor_entregue_centavos', 10000
  )),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_dinheiro;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'venda dinheiro criada: ' || r::text);
  PERFORM public.test_assert(r -> 'pagamentos' -> 0 ->> 'status' = 'registrado', 'linha registrada');
  PERFORM public.test_assert(r -> 'pagamentos' -> 0 ->> 'troco_centavos' = '510', 'troco 510');
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 1,
    'um único evento de ledger'
  );
  PERFORM public.test_assert(
    (SELECT valor_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 9490,
    'líquido 9490'
  );
  PERFORM public.test_assert(
    (SELECT valor_entregue_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 10000,
    'entregue 10000'
  );
  PERFORM public.test_assert(
    (SELECT troco_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 510,
    'troco gravado'
  );
  PERFORM public.test_assert(
    (SELECT forma_pagamento_efetiva FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 'dinheiro',
    'forma efetiva dinheiro'
  );
  PERFORM public.test_assert(
    (SELECT origem FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 'pdv',
    'origem pdv'
  );
  PERFORM public.test_assert(
    (SELECT caixa_sessao_id FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid)
      = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
    'sessão de caixa vinculada'
  );
  PERFORM public.test_assert(
    (SELECT pagamento_status FROM public.pedidos
      WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 'pago',
    'pedido quitado'
  );
  PERFORM public.test_assert(
    NOT EXISTS (
      SELECT 1 FROM public.pedido_pagamento_eventos
       WHERE chave_idempotencia LIKE 'pedido:confirmacao:%'
    ),
    'trigger legado não duplicou evento'
  );
END;
$$;

-- 2. Repetição da mesma venda: ja_criado + repetido, sem segundo evento.
CREATE TEMP TABLE r_repetido AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000001'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90, 'observacoes', 'ensaio'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 9490, 'valor_entregue_centavos', 10000
  )),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_repetido;
  PERFORM public.test_assert(r ->> 'status' = 'ja_criado', 'reenvio devolve ja_criado: ' || r::text);
  PERFORM public.test_assert(r -> 'pagamentos' -> 0 ->> 'status' = 'repetido', 'linha repetida');
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 1,
    'reenvio não duplicou ledger'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedidos
      WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001'::uuid) = 1,
    'reenvio não duplicou pedido'
  );
END;
$$;

-- 3. Mesma chave, sessão divergente: recusa e nenhuma alteração.
CREATE TEMP TABLE r_sessao_divergente AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000001'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 94.90, 'observacoes', 'ensaio'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 94.90
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 9490, 'valor_entregue_centavos', 10000
  )),
  'aaaaaaaa-0000-0000-0000-000000000002'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_sessao_divergente;
  PERFORM public.test_assert(
    r ->> 'status' = 'idempotencia_divergente_sessao',
    'divergência de sessão recusada: ' || r::text
  );
  PERFORM public.test_assert(
    (SELECT caixa_sessao_id FROM public.pedido_pagamento_eventos
      WHERE chave_idempotencia = 'pdv:bbbbbbbb-0000-0000-0000-000000000001:1')
      = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
    'sessão original preservada'
  );
END;
$$;

-- 4. Dinheiro sem caixa aberto: recusa antes de criar pedido.
CREATE TEMP TABLE r_caixa_fechado AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000002'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 50.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 50.00
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 5000, 'valor_entregue_centavos', 5000
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_caixa_fechado;
  PERFORM public.test_assert(r ->> 'status' = 'caixa_fechado', 'caixa fechado: ' || r::text);
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos WHERE id = 'bbbbbbbb-0000-0000-0000-000000000002'::uuid),
    'nenhum pedido criado com caixa fechado'
  );
END;
$$;

-- 5. Pix sem confirmação efetiva: recusa antes de criar pedido.
CREATE TEMP TABLE r_pix_sem_confirmacao AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000003'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 50.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 50.00
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'pix', 'valor_centavos', 5000, 'confirmado', false
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_pix_sem_confirmacao;
  PERFORM public.test_assert(
    r ->> 'status' = 'confirmacao_efetiva_requerida',
    'Pix sem confirmação recusado: ' || r::text
  );
END;
$$;

-- 6. Pix confirmado, sem caixa físico: ledger registrado.
CREATE TEMP TABLE r_pix_confirmado AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000004'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 50.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 50.00
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'pix', 'valor_centavos', 5000, 'confirmado', true
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_pix_confirmado;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'Pix confirmado criado: ' || r::text);
  PERFORM public.test_assert(
    (SELECT forma_pagamento_efetiva FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000004'::uuid) = 'pix',
    'forma efetiva pix'
  );
  PERFORM public.test_assert(
    (SELECT caixa_sessao_id FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000004'::uuid) IS NULL,
    'Pix não inventa sessão de caixa'
  );
END;
$$;

-- 7. Pagamento dividido: duas linhas, chaves distintas e um único ledger.
CREATE TEMP TABLE r_dividido AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000005'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 100.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 100.00
  )),
  jsonb_build_array(
    jsonb_build_object(
      'meio', 'dinheiro', 'valor_centavos', 4000, 'valor_entregue_centavos', 5000
    ),
    jsonb_build_object('meio', 'pix', 'valor_centavos', 6000, 'confirmado', true)
  ),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_dividido;
  PERFORM public.test_assert(r ->> 'status' = 'criado', 'pagamento dividido criado: ' || r::text);
  PERFORM public.test_assert(jsonb_array_length(r -> 'pagamentos') = 2, 'duas linhas');
  PERFORM public.test_assert(
    (SELECT count(DISTINCT chave_idempotencia) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000005'::uuid) = 2,
    'chaves distintas'
  );
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000005'::uuid) = 2,
    'dois eventos, sem duplicidade'
  );
  PERFORM public.test_assert(
    (SELECT troco_centavos FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000005'::uuid
        AND chave_idempotencia LIKE '%:1') = 1000,
    'troco da linha em dinheiro'
  );
  PERFORM public.test_assert(
    (SELECT pagamento_status FROM public.pedidos
      WHERE id = 'bbbbbbbb-0000-0000-0000-000000000005'::uuid) = 'pago',
    'pagamento dividido quita o pedido'
  );
END;
$$;

-- 8. Soma divergente: transação inteira é desfeita.
CREATE TEMP TABLE r_soma_divergente AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000006'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro', 'total', 100.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 100.00
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'dinheiro', 'valor_centavos', 5000, 'valor_entregue_centavos', 5000
  )),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_soma_divergente;
  PERFORM public.test_assert(
    r ->> 'status' = 'soma_pagamentos_divergente',
    'soma divergente recusada: ' || r::text
  );
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos WHERE id = 'bbbbbbbb-0000-0000-0000-000000000006'::uuid),
    'pedido desfeito'
  );
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedido_pagamento_eventos
      WHERE pedido_id = 'bbbbbbbb-0000-0000-0000-000000000006'::uuid),
    'ledger desfeito'
  );
END;
$$;

-- 9. Permissão individual: papel sem capacidade não registra nada.
UPDATE public.test_ctx
   SET papel = 'atendente', capacidades = '{}'::text[];

CREATE TEMP TABLE r_nao_autorizado AS
SELECT public.registrar_venda_pdv_atomica(
  'bbbbbbbb-0000-0000-0000-000000000007'::uuid,
  jsonb_build_object(
    'cliente_nome', 'Balcão', 'telefone', '', 'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix', 'total', 50.00
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'cccccccc-0000-0000-0000-000000000001'::uuid,
    'nome', 'Item', 'quantidade', 1, 'preco', 50.00
  )),
  jsonb_build_array(jsonb_build_object(
    'meio', 'pix', 'valor_centavos', 5000, 'confirmado', true
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_nao_autorizado;
  PERFORM public.test_assert(r ->> 'status' = 'nao_autorizado', 'sem capacidade: ' || r::text);
  PERFORM public.test_assert(
    NOT EXISTS (SELECT 1 FROM public.pedidos WHERE id = 'bbbbbbbb-0000-0000-0000-000000000007'::uuid),
    'sem capacidade não cria pedido'
  );
END;
$$;

UPDATE public.test_ctx
   SET papel = 'admin', capacidades = ARRAY['receber_pagamento'];

-- 10. Consulta por chave após resposta inconclusiva.
DO $$
DECLARE r jsonb;
BEGIN
  r := public.verificar_recebimento_por_chave('pdv:bbbbbbbb-0000-0000-0000-000000000001:1');
  PERFORM public.test_assert(r ->> 'status' = 'registrado', 'consulta por chave: ' || r::text);
  PERFORM public.test_assert(r ->> 'origem' = 'pdv', 'consulta expõe origem');
  PERFORM public.test_assert(r ->> 'troco_centavos' = '510', 'consulta expõe troco');
  r := public.verificar_recebimento_por_chave('pdv:bbbbbbbb-0000-0000-0000-000000000006:1');
  PERFORM public.test_assert(r ->> 'status' = 'nao_registrado', 'chave inexistente: ' || r::text);
END;
$$;

SELECT '0144_OK' AS resultado;
