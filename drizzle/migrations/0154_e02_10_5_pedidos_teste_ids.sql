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
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_usuario uuid := auth.uid();
BEGIN
  IF v_usuario IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.user_roles r WHERE r.user_id = v_usuario
      AND r.role::text IN ('admin','financeiro','atendente','contador','producao')
  ) THEN
    RAISE EXCEPTION 'indicadores_sem_permissao' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT coalesce(array_agg(pedido_id ORDER BY pedido_id), '{}'::uuid[])
    FROM public.registros_teste);
END;
$$;

COMMENT ON FUNCTION public.pedidos_teste_ids() IS
  'E02.10.5: lista somente os IDs de pedidos marcados como teste. Uso obrigatório para excluir registros de teste dos indicadores de negócio; não expõe a tabela registros_teste.';

REVOKE ALL ON FUNCTION public.pedidos_teste_ids()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pedidos_teste_ids()
  TO authenticated;

REVOKE EXECUTE ON FUNCTION public.pedido_e_registro_teste(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- O cardápio recebe apenas sugestões ordenadas, sem números, IDs de pedidos
-- ou contagens de vendas. A classificação e a agregação ocorrem no banco.
CREATE OR REPLACE FUNCTION public.sugerir_produtos_carrinho(p_produtos uuid[])
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  WITH compras AS (
    SELECT DISTINCT i.pedido_id
      FROM public.pedido_itens i
      JOIN public.pedidos p ON p.id = i.pedido_id
     WHERE cardinality(p_produtos) BETWEEN 1 AND 50
       AND i.produto_id = ANY(p_produtos)
       AND p.status <> 'cancelado'
       AND NOT EXISTS (SELECT FROM public.registros_teste t WHERE t.pedido_id = p.id)
  ), sugestoes AS (
    SELECT i.produto_id, count(DISTINCT i.pedido_id) AS frequencia
      FROM compras c
      JOIN public.pedido_itens i USING (pedido_id)
      JOIN public.produtos p ON p.id = i.produto_id
      JOIN public.comercial_produto_config cfg ON cfg.produto_id = p.id
     WHERE p.disponivel AND cfg.disponivel_cardapio AND NOT (i.produto_id = ANY(p_produtos))
     GROUP BY i.produto_id
     ORDER BY frequencia DESC, i.produto_id
     LIMIT 4
  )
  SELECT coalesce(array_agg(produto_id ORDER BY frequencia DESC, produto_id), '{}'::uuid[])
  FROM sugestoes;
$$;

REVOKE ALL ON FUNCTION public.sugerir_produtos_carrinho(uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sugerir_produtos_carrinho(uuid[]) TO anon, authenticated;

COMMIT;
