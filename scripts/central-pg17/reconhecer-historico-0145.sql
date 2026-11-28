-- Reconciliação do histórico da migration 0145 em homologação.
-- Preparada em 28/11/2026. NÃO EXECUTADA nesta rodada: depende de autorização
-- expressa, destino declarado (lflzlcqinarrcgncafol) e aplicação prévia da DDL.
-- A versão canônica segue a sequência oficial:
--   0142 = 20261128071000, 0143 = 20261128071001, 0144 = 20261128071002,
--   0145 = 20261128071003 (pdv_pagamento_posterior_0145).
-- Este arquivo NÃO reaplica DDL, não altera dados, papéis, capacidades, RLS
-- nem o corpo da RPC: apenas insere a linha de histórico com o SQL integral.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_proc p
     WHERE p.oid = 'public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure
       AND p.prosrc LIKE '%modo_recebimento%'
  ) THEN
    RAISE EXCEPTION 'reconhecimento_0145_sem_ddl_aplicada';
  END IF;
END
$guard$;

INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES ('20261128071003', 'pdv_pagamento_posterior_0145', ARRAY[$rec0145$-- 0145 — pagamento posterior no PDV (correção P0 local).
--
-- MINUTA LOCAL — NÃO APLICADA. Nenhuma migration remota foi executada.
-- A aplicação depende de autorização expressa, backup recuperável, janela
-- coordenada e destino declarado (homologação: lflzlcqinarrcgncafol).
--
-- A 0144 NÃO deve ser reaplicada. Esta minuta apenas substitui o corpo da
-- função `registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)` pela
-- versão que distingue:
--   - modo_recebimento = 'agora': soma fecha com o total e toda linha é
--     confirmada pela RPC canônica da 0142;
--   - modo_recebimento = 'retirada': a soma das linhas confirmadas pode ser
--     parcial ou zero; o restante fica pendente e NÃO gera evento financeiro.
--
-- A preferência `forma_pagamento` continua gravada no pedido pelo 0095; o modo
-- é devolvido na resposta e registrado nas observações enviadas pelo cliente.
-- Nenhum valor é presumido, nenhum caixa é inventado e nenhuma proteção da
-- 0142 é contornada. Pagamentos antecipados parciais usam as mesmas chaves
-- `pdv:<pedido>:<linha>` e a mesma RPC efetiva.

BEGIN;
SET LOCAL lock_timeout = '5s';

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
  v_modo text;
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
     OR jsonb_typeof(p_pagamentos) <> 'array' THEN
    RETURN jsonb_build_object('status', 'preparacao_pdv_invalida');
  END IF;

  v_modo := lower(btrim(COALESCE(p_dados ->> 'modo_recebimento', 'agora')));
  IF v_modo NOT IN ('agora', 'retirada') THEN
    RETURN jsonb_build_object('status', 'modo_recebimento_invalido');
  END IF;

  -- Receber agora exige ao menos uma linha efetiva. Pagar na retirada permite
  -- zero linhas: o pedido nasce pendente, sem ledger e sem movimento de caixa.
  IF v_modo = 'agora' AND jsonb_array_length(p_pagamentos) = 0 THEN
    RETURN jsonb_build_object('status', 'preparacao_pdv_invalida');
  END IF;

  -- O cliente nunca decide que o pedido nasce pago. A preferência original
  -- continua em p_dados.forma_pagamento; o modo volta na resposta e segue nas
  -- observações enviadas pelo cliente para auditoria operacional.
  v_dados := jsonb_set(p_dados, '{pagamento_imediato}', 'false'::jsonb, true);
  v_dados := jsonb_set(v_dados, '{modo_recebimento}', to_jsonb(v_modo), true);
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

  -- Dinheiro exige caixa aberto somente quando há recebimento efetivo.
  -- Pix/cartão não dependem do caixa físico; um id informado precisa estar
  -- aberto para ser vinculado.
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
    -- Criação e recebimentos na mesma transação. Qualquer recusa desfaz
    -- pedido, reservas, histórico e ledger antes do retorno JSON.
    v_criacao := public.criar_pedido_com_reserva(p_id, 'pdv', v_dados, p_itens);
    v_status := COALESCE(v_criacao ->> 'status', '');
    IF v_status NOT IN ('criado', 'ja_criado') THEN
      RAISE EXCEPTION 'criacao_recusada'
        USING ERRCODE = 'P0144', DETAIL = v_criacao::text;
    END IF;

    v_pedido_id := COALESCE((v_criacao ->> 'pedido_id')::uuid, p_id);
    v_total_centavos := round((v_criacao ->> 'total')::numeric * 100)::bigint;

    IF v_modo = 'agora' THEN
      IF v_soma <> v_total_centavos THEN
        RAISE EXCEPTION 'soma_pagamentos_divergente'
          USING ERRCODE = 'P0144',
                DETAIL = jsonb_build_object(
                  'total_centavos', v_total_centavos,
                  'soma_centavos', v_soma
                )::text;
      END IF;
    ELSIF v_soma > v_total_centavos THEN
      RAISE EXCEPTION 'soma_pagamentos_divergente'
        USING ERRCODE = 'P0144',
              DETAIL = jsonb_build_object(
                'total_centavos', v_total_centavos,
                'soma_centavos', v_soma
              )::text;
    END IF;

    -- Pedido pré-existente do fluxo antigo já tem ledger da 0106. Nunca
    -- acrescentar evento novo nem reescrever o evento antigo.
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
        -- Atualiza somente o evento recém-criado pela RPC canônica.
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
      RETURN jsonb_build_object('status', SQLERRM, 'detalhe', v_detalhe,
        'modo_recebimento', v_modo);
  END;

  RETURN jsonb_build_object(
    'status', v_status,
    'pedido_id', v_pedido_id,
    'numero', v_criacao ->> 'numero',
    'total_centavos', v_total_centavos,
    'origem', 'pdv',
    'modo_recebimento', v_modo,
    'valor_recebido_centavos', v_soma,
    'saldo_centavos', v_total_centavos - v_soma,
    'caixa_sessao_id', p_caixa_sessao_id,
    'pagamentos', v_itens
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)
  TO authenticated;

COMMIT;

-- Verificação local obrigatória antes de qualquer publicação:
--   powershell -File scripts/central-pg17/ensaio-final-0145.ps1 -Scratch <fora-do-erp>
$rec0145$])
ON CONFLICT (version) DO NOTHING;

COMMIT;