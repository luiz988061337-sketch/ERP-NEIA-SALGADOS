-- E02.10.5 - leitura auditável dos IDs de pedidos marcados como teste.
-- PREPARADO LOCAL; NÃO APLICADO EM HOMOLOGAÇÃO OU PRODUÇÃO.
--
-- A tabela public.registros_teste é protegida por RLS sem políticas e tem os
-- privilégios revogados de anon/authenticated. Para que os indicadores de
-- negócio possam excluir os registros de teste sem expor a tabela, esta
-- migration publica apenas a lista de IDs, via função SECURITY DEFINER.
--
-- Nenhum dado financeiro, fiscal ou de estoque é alterado. O ledger e o
-- extrato de caixa continuam sendo lidos integralmente para auditoria.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.registros_teste') IS NULL THEN
    RAISE EXCEPTION 'dependencia_ausente: public.registros_teste (0152)';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.pedidos_teste_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT coalesce(array_agg(pedido_id ORDER BY pedido_id), '{}'::uuid[])
    FROM public.registros_teste;
$$;

COMMENT ON FUNCTION public.pedidos_teste_ids() IS
  'E02.10.5: lista somente os IDs de pedidos marcados como teste. Uso obrigatório para excluir registros de teste dos indicadores de negócio; não expõe a tabela registros_teste.';

REVOKE ALL ON FUNCTION public.pedidos_teste_ids()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pedidos_teste_ids()
  TO authenticated, service_role;

COMMIT;
