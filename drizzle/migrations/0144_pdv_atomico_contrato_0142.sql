-- 0144 — integração atômica do PDV ao contrato canônico da 0142.
--
-- MINUTA LOCAL — NÃO APLICADA. Depende de autorização expressa, backup
-- recuperável atualizado, janela coordenada e validação manual. Destino
-- autorizado somente com declaração explícita: lflzlcqinarrcgncafol.
--
-- Problema tratado: hoje o PDV cria o pedido já `pago`; a trigger da 0106
-- grava o ledger com a forma preferida e sem forma efetiva/valor entregue/
-- troco. Esta minuta NÃO altera pedidos históricos, não faz backfill e não
-- cria um segundo ledger. Para vendas futuras, a criação passa a nascer
-- `pendente` e cada linha de pagamento é registrada pela RPC canônica
-- `registrar_pagamento_pedido_efetivo` (0142), na mesma transação.
--
-- Regras propostas:
--   - dinheiro exige sessão de caixa aberta e é vinculado a ela;
--   - Pix/crédito/débito exigem confirmação efetiva e não dependem do caixa
--     físico;
--   - pedidos podem ser montados/nascem pendentes com caixa fechado;
--   - a soma das linhas deve fechar exatamente com o total do pedido;
--   - chaves de idempotência são derivadas do UUID do pedido + índice da
--     linha, distintas entre si; repetição devolve `repetido`, sem novo
--     evento; divergência de sessão na repetição é recusada;
--   - um pedido pré-existente criado pelo fluxo antigo é devolvido como
--     `ja_criado_legado`, sem nenhum pagamento novo.
--
-- Reversão local: scripts/central-pg17/reverter-0144.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.pedido_pagamento_eventos
  ADD COLUMN IF NOT EXISTS origem text,
  ADD COLUMN IF NOT EXISTS caixa_sessao_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'pedido_pagamento_eventos_origem_check'
  ) THEN
    ALTER TABLE public.pedido_pagamento_eventos
      ADD CONSTRAINT pedido_pagamento_eventos_origem_check
      CHECK (origem IS NULL OR btrim(origem) IN ('checkout', 'pdv', 'atendente'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'pedido_pagamento_eventos_caixa_sessao_fk'
  ) THEN
    ALTER TABLE public.pedido_pagamento_eventos
      ADD CONSTRAINT pedido_pagamento_eventos_caixa_sessao_fk
      FOREIGN KEY (caixa_sessao_id) REFERENCES public.caixa_sessoes(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS pedido_pagamento_eventos_caixa_sessao_idx
  ON public.pedido_pagamento_eventos (caixa_sessao_id)
  WHERE caixa_sessao_id IS NOT NULL;

-- Registro atômico: criação pendente + uma chamada por linha à RPC da 0142.
-- Nenhuma capacidade é concedida por esta função; as verificações da criação
-- e da RPC canônica continuam sendo as autoridades.
CREATE OR REPLACE FUNCTION public.registrar_venda_pdv_atomica(
  p_id uuid,
  p_dados jsonb,
  p_itens jsonb,
  p_pagamentos jsonb,
  p_caixa_sessao_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_dados jsonb;
  v_pagamentos jsonb;
  v_linha jsonb;
  v_criacao jsonb;
  v_resposta jsonb;
  v_item jsonb;
  v_itens jsonb := '[]'::jsonb;
  v_status text;
  v_pedido_id uuid;
  v_total_centavos bigint;
  v_soma bigint := 0;
  v_i integer;
  v_meio text;
  v_valor bigint;
  v_entregue bigint;
  v_confirmado boolean;
  v_chave text;
  v_evento_id uuid;
  v_evento_origem text;
  v_evento_sessao uuid;
  v_sessao_status text;
  v_detalhe text;
BEGIN
  IF v_uid IS NULL
     OR NOT (
       public.has_role(v_uid, 'admin'::public.app_role)
       OR public.has_role(v_uid, 'atendente'::public.app_role)
     )
     OR NOT neia_operacao.tem_capacidade(v_uid, 'receber_pagamento') THEN
    RETURN jsonb_build_object('status', 'nao_autorizado');
  END IF;

  IF p_id IS NULL
     OR jsonb_typeof(p_dados) <> 'object'
     OR jsonb_typeof(p_itens) <> 'array'
     OR jsonb_array_length(p_itens) = 0
     OR jsonb_typeof(p_pagamentos) <> 'array'
     OR jsonb_array_length(p_pagamentos) = 0 THEN
    RETURN jsonb_build_object('status', 'preparacao_pdv_invalida');
  END IF;

  -- O cliente nunca decide que o pedido nasce pago. A preferência original
  -- continua em p_dados.forma_pagamento; apenas o nascimento é forçado a
  -- pendente para que o ledger seja gravado pela RPC efetiva.
  v_dados := jsonb_set(p_dados, '{pagamento_imediato}', 'false'::jsonb, true);
  v_pagamentos := p_pagamentos;

  FOR v_i IN 0..jsonb_array_length(v_pagamentos) - 1 LOOP
    v_linha := v_pagamentos -> v_i;
    IF jsonb_typeof(v_linha) <> 'object' THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;

    v_meio := lower(btrim(COALESCE(v_linha ->> 'meio', '')));
    IF v_meio NOT IN ('dinheiro', 'pix', 'credito', 'debito')
       OR jsonb_typeof(v_linha -> 'valor_centavos') <> 'number'
       OR (v_linha ->> 'valor_centavos') !~ '^[0-9]{1,12}$' THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;
    v_valor := (v_linha ->> 'valor_centavos')::bigint;
    IF v_valor <= 0 THEN
      RETURN jsonb_build_object('status', 'pagamentos_invalidos', 'linha', v_i + 1);
    END IF;

    v_confirmado := CASE
      WHEN jsonb_typeof(v_linha -> 'confirmado') = 'boolean'
        THEN (v_linha ->> 'confirmado')::boolean
      ELSE false
    END;
    v_entregue := NULL;

    IF v_meio = 'dinheiro' THEN
      IF jsonb_typeof(v_linha -> 'valor_entregue_centavos') <> 'number'
         OR (v_linha ->> 'valor_entregue_centavos') !~ '^[0-9]{1,12}$' THEN
        RETURN jsonb_build_object(
          'status', 'pagamentos_invalidos', 'linha', v_i + 1,
          'detalhe', 'informe o valor entregue em dinheiro'
        );
      END IF;
      v_entregue := (v_linha ->> 'valor_entregue_centavos')::bigint;
      IF v_entregue < v_valor THEN
        RETURN jsonb_build_object(
          'status', 'pagamentos_invalidos', 'linha', v_i + 1,
          'detalhe', 'valor entregue menor que o devido'
        );
      END IF;
      v_confirmado := false;
    ELSIF v_confirmado IS NOT TRUE
       OR (v_linha ? 'valor_entregue_centavos'
           AND jsonb_typeof(v_linha -> 'valor_entregue_centavos') IS DISTINCT FROM 'null') THEN
      RETURN jsonb_build_object(
        'status', 'confirmacao_efetiva_requerida', 'linha', v_i + 1
      );
    END IF;

    v_soma := v_soma + v_valor;
  END LOOP;

  -- Dinheiro exige caixa aberto. Pix/cartão não dependem do caixa físico,
  -- mas um sessão informada precisa estar aberta para ser vinculada.
  IF p_caixa_sessao_id IS NOT NULL THEN
    SELECT status INTO v_sessao_status
      FROM public.caixa_sessoes
     WHERE id = p_caixa_sessao_id
     FOR SHARE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'sessao_caixa_invalida');
    END IF;
    IF v_sessao_status <> 'aberta' THEN
      RETURN jsonb_build_object('status', 'caixa_fechado');
    END IF;
  ELSIF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(v_pagamentos) AS e(valor)
     WHERE lower(btrim(COALESCE(e.valor ->> 'meio', ''))) = 'dinheiro'
  ) THEN
    RETURN jsonb_build_object('status', 'caixa_fechado');
  END IF;

  BEGIN
    -- A criação e todos os recebimentos vivem na mesma transação. Qualquer
    -- recusa abaixo lança exceção com SQLSTATE próprio: o bloco interno é
    -- revertido (pedido, reservas, histórico e ledger) antes do retorno JSON.
    v_criacao := public.criar_pedido_com_reserva(p_id, 'pdv', v_dados, p_itens);
    v_status := COALESCE(v_criacao ->> 'status', '');
    IF v_status NOT IN ('criado', 'ja_criado') THEN
      RAISE EXCEPTION 'criacao_recusada'
        USING ERRCODE = 'P0144', DETAIL = v_criacao::text;
    END IF;

    v_pedido_id := COALESCE((v_criacao ->> 'pedido_id')::uuid, p_id);
    v_total_centavos := round((v_criacao ->> 'total')::numeric * 100)::bigint;
    IF v_soma <> v_total_centavos THEN
      RAISE EXCEPTION 'soma_pagamentos_divergente'
        USING ERRCODE = 'P0144',
              DETAIL = jsonb_build_object(
                'total_centavos', v_total_centavos,
                'soma_centavos', v_soma
              )::text;
    END IF;

    -- Pedido pré-existente do fluxo antigo já tem ledger da 0106. Nunca
    -- acrescentar um evento novo nem reescrever o evento antigo.
    IF v_status = 'ja_criado' AND EXISTS (
      SELECT 1
        FROM public.pedido_pagamento_eventos
       WHERE pedido_id = v_pedido_id
         AND (chave_idempotencia IS NULL
              OR chave_idempotencia NOT LIKE 'pdv:' || v_pedido_id::text || ':%')
    ) THEN
      RAISE EXCEPTION 'ja_criado_legado'
        USING ERRCODE = 'P0144',
              DETAIL = 'pedido existente fora do contrato atômico; nenhum pagamento foi registrado';
    END IF;

    FOR v_i IN 0..jsonb_array_length(v_pagamentos) - 1 LOOP
      v_linha := v_pagamentos -> v_i;
      v_meio := lower(btrim(COALESCE(v_linha ->> 'meio', '')));
      v_valor := (v_linha ->> 'valor_centavos')::bigint;
      v_entregue := CASE
        WHEN jsonb_typeof(v_linha -> 'valor_entregue_centavos') = 'number'
          THEN (v_linha ->> 'valor_entregue_centavos')::bigint
        ELSE NULL
      END;
      v_confirmado := CASE
        WHEN jsonb_typeof(v_linha -> 'confirmado') = 'boolean'
          THEN (v_linha ->> 'confirmado')::boolean
        ELSE false
      END;
      -- Chave derivada: estável na repetição, distinta por linha e impossível
      -- de colidir com a chave `pedido:confirmacao:` da trigger antiga.
      v_chave := 'pdv:' || v_pedido_id::text || ':' || (v_i + 1)::text;

      v_resposta := public.registrar_pagamento_pedido_efetivo(
        p_pedido_id => v_pedido_id,
        p_valor_centavos => v_valor,
        p_chave_idempotencia => v_chave,
        p_forma_efetiva => v_meio,
        p_valor_entregue_centavos => v_entregue,
        p_confirmado => v_confirmado
      );

      IF COALESCE(v_resposta ->> 'status', '') NOT IN ('registrado', 'repetido')
         OR NULLIF(v_resposta ->> 'evento_id', '') IS NULL THEN
        RAISE EXCEPTION 'pagamento_recusado'
          USING ERRCODE = 'P0144',
                DETAIL = jsonb_build_object(
                  'linha', v_i + 1, 'resposta', v_resposta
                )::text;
      END IF;

      v_evento_id := (v_resposta ->> 'evento_id')::uuid;
      IF v_resposta ->> 'status' = 'repetido' THEN
        SELECT origem, caixa_sessao_id
          INTO v_evento_origem, v_evento_sessao
          FROM public.pedido_pagamento_eventos
         WHERE id = v_evento_id;
        IF v_evento_origem IS DISTINCT FROM 'pdv'
           OR v_evento_sessao IS DISTINCT FROM p_caixa_sessao_id THEN
          RAISE EXCEPTION 'idempotencia_divergente_sessao'
            USING ERRCODE = 'P0144',
                  DETAIL = jsonb_build_object('linha', v_i + 1)::text;
        END IF;
      ELSE
        -- Atualiza somente o evento recém-criado pela RPC canônica: nenhuma
        -- linha nova é inserida aqui e nenhum evento antigo é tocado.
        UPDATE public.pedido_pagamento_eventos
           SET origem = 'pdv',
               caixa_sessao_id = p_caixa_sessao_id
         WHERE id = v_evento_id;
      END IF;

      v_item := jsonb_build_object(
        'linha', v_i + 1,
        'meio', v_meio,
        'valor_centavos', v_valor,
        'chave_idempotencia', v_chave,
        'status', v_resposta ->> 'status',
        'evento_id', v_evento_id,
        'troco_centavos', v_resposta ->> 'troco_centavos',
        'saldo_centavos', v_resposta ->> 'saldo_centavos'
      );
      v_itens := v_itens || jsonb_build_array(v_item);
    END LOOP;
  EXCEPTION
    WHEN SQLSTATE 'P0144' THEN
      GET STACKED DIAGNOSTICS v_detalhe = PG_EXCEPTION_DETAIL;
      RETURN jsonb_build_object('status', SQLERRM, 'detalhe', v_detalhe);
  END;

  RETURN jsonb_build_object(
    'status', v_status,
    'pedido_id', v_pedido_id,
    'numero', v_criacao ->> 'numero',
    'total_centavos', v_total_centavos,
    'origem', 'pdv',
    'caixa_sessao_id', p_caixa_sessao_id,
    'pagamentos', v_itens
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  TO authenticated;

-- A consulta por chave continua sendo a única forma segura de resolver uma
-- resposta inconclusiva. As duas colunas novas são apenas informação extra.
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
    'origem', v_evento.origem,
    'caixa_sessao_id', v_evento.caixa_sessao_id,
    'created_at', v_evento.created_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verificar_recebimento_por_chave(text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.verificar_recebimento_por_chave(text)
  TO authenticated;

COMMIT;
