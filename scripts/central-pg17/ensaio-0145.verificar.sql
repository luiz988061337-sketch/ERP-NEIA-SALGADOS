-- Verificação da reversão após o ensaio 0145: a 0145 substituiu apenas o corpo
-- da RPC da 0144; a remoção não pode apagar o ledger canônico da 0142.
CREATE OR REPLACE FUNCTION public.test_assert(p_condicao boolean, p_mensagem text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_condicao IS NOT TRUE THEN
    RAISE EXCEPTION 'ASSERT: %', p_mensagem;
  END IF;
END;
$$;

DO $$
DECLARE r jsonb;
BEGIN
  PERFORM public.test_assert(
    to_regprocedure('public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)') IS NULL,
    'RPC da 0144/0145 removida'
  );
  PERFORM public.test_assert(
    to_regprocedure('public.registrar_pagamento_pedido_efetivo(uuid, bigint, text, text, bigint, boolean)') IS NOT NULL,
    'RPC canônica da 0142 preservada'
  );
  PERFORM public.test_assert(
    NOT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'pedido_pagamento_eventos'
         AND column_name IN ('origem', 'caixa_sessao_id')
    ),
    'colunas da 0144 removidas'
  );
  -- 4 eventos do ensaio 0144 + 3 eventos do ensaio 0145 (dois parciais e um
  -- dinheiro com troco). Nenhum evento da criação pendente sem recebimento.
  PERFORM public.test_assert(
    (SELECT count(*) FROM public.pedido_pagamento_eventos) = 7,
    'ledger preservado pela reversão'
  );
  PERFORM public.test_assert(
    NOT EXISTS (
      SELECT 1 FROM public.pedido_pagamento_eventos
       WHERE pedido_id = 'eeeeeeee-0000-0000-0000-000000000001'::uuid
    ),
    'pedido pendente sem recebimento não gerou evento'
  );

  r := public.verificar_recebimento_por_chave('pdv:bbbbbbbb-0000-0000-0000-000000000001:1');
  PERFORM public.test_assert(r ->> 'status' = 'registrado', 'consulta da 0142 preservada');
  PERFORM public.test_assert(NOT (r ? 'origem'), 'consulta da 0142 não expõe origem');
  PERFORM public.test_assert(NOT (r ? 'caixa_sessao_id'), 'consulta da 0142 não expõe sessão');
END;
$$;

SELECT '0145_REVERSAO_OK' AS resultado;
