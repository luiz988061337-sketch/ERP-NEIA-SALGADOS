-- Verificação local da regra alterada pela 0143: retirada PDV sem telefone.
CREATE OR REPLACE FUNCTION public.test_assert(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'ASSERT: %', p_mensagem;
  END IF;
END;
$$;

CREATE TEMP TABLE r_pdv_sem_telefone AS
SELECT public.criar_pedido_com_reserva(
  'dddddddd-0000-0000-0000-000000000001'::uuid,
  'pdv',
  jsonb_build_object(
    'cliente_nome', 'Balcão',
    'telefone', '',
    'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'eeeeeeee-0000-0000-0000-000000000001'::uuid,
    'quantidade', 1
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_pdv_sem_telefone;
  PERFORM public.test_assert(
    r ->> 'status' = 'produto_inexistente',
    'retirada PDV sem telefone deve passar da validação de telefone; recebido: ' || r::text
  );
END;
$$;

CREATE TEMP TABLE r_checkout_sem_telefone AS
SELECT public.criar_pedido_com_reserva(
  'dddddddd-0000-0000-0000-000000000002'::uuid,
  'checkout',
  jsonb_build_object(
    'cliente_nome', 'Cliente',
    'telefone', '',
    'tipo_entrega', 'retirada',
    'forma_pagamento', 'pix'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'eeeeeeee-0000-0000-0000-000000000001'::uuid,
    'quantidade', 1
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_checkout_sem_telefone;
  PERFORM public.test_assert(
    r ->> 'status' = 'dados_invalidos' AND r ->> 'campo' = 'telefone',
    'checkout sem telefone continua recusado; recebido: ' || r::text
  );
END;
$$;

CREATE TEMP TABLE r_pdv_telefone_invalido AS
SELECT public.criar_pedido_com_reserva(
  'dddddddd-0000-0000-0000-000000000003'::uuid,
  'pdv',
  jsonb_build_object(
    'cliente_nome', 'Balcão',
    'telefone', '123',
    'tipo_entrega', 'retirada',
    'forma_pagamento', 'dinheiro'
  ),
  jsonb_build_array(jsonb_build_object(
    'produto_id', 'eeeeeeee-0000-0000-0000-000000000001'::uuid,
    'quantidade', 1
  ))
) AS resp;

DO $$
DECLARE r jsonb;
BEGIN
  SELECT resp INTO r FROM r_pdv_telefone_invalido;
  PERFORM public.test_assert(
    r ->> 'status' = 'dados_invalidos' AND r ->> 'campo' = 'telefone',
    'telefone inválido informado continua recusado; recebido: ' || r::text
  );
END;
$$;

SELECT '0143_OK' AS resultado;
