-- Reversão local da minuta 0144 — NÃO APLICADA em banco remoto.
-- Restaura a consulta por chave da 0142 e remove apenas as adições da 0144.
-- O ledger canônico, os eventos existentes e a RPC da 0142 são preservados.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid);

CREATE OR REPLACE FUNCTION public.verificar_recebimento_por_chave(
  p_chave_idempotencia text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_evento public.pedido_pagamento_eventos%ROWTYPE;
BEGIN
  IF p_chave_idempotencia IS NULL
     OR length(btrim(p_chave_idempotencia)) NOT BETWEEN 1 AND 160 THEN
    RETURN jsonb_build_object('status', 'dados_invalidos');
  END IF;
  IF NOT neia_operacao.tem_capacidade(auth.uid(), 'receber_pagamento') THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;
  IF NOT (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'financeiro')
    OR public.has_role(auth.uid(), 'atendente')
  ) THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;
  SELECT * INTO v_evento FROM public.pedido_pagamento_eventos
   WHERE chave_idempotencia = p_chave_idempotencia;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'nao_registrado');
  END IF;
  RETURN jsonb_build_object(
    'status', 'registrado',
    'evento_id', v_evento.id,
    'pedido_id', v_evento.pedido_id,
    'tipo', v_evento.tipo,
    'valor_centavos', v_evento.valor_centavos,
    'forma_efetiva', COALESCE(v_evento.forma_pagamento_efetiva, v_evento.forma_pagamento),
    'valor_entregue_centavos', v_evento.valor_entregue_centavos,
    'troco_centavos', v_evento.troco_centavos,
    'created_at', v_evento.created_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verificar_recebimento_por_chave(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verificar_recebimento_por_chave(text)
  TO authenticated;

DROP INDEX IF EXISTS public.pedido_pagamento_eventos_caixa_sessao_idx;
ALTER TABLE public.pedido_pagamento_eventos
  DROP CONSTRAINT IF EXISTS pedido_pagamento_eventos_caixa_sessao_fk,
  DROP CONSTRAINT IF EXISTS pedido_pagamento_eventos_origem_check,
  DROP COLUMN IF EXISTS caixa_sessao_id,
  DROP COLUMN IF EXISTS origem;

COMMIT;
