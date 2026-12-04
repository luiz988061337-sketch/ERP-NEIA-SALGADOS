-- E02.10.4 - reversão segura da 0129 restrita.
-- Executar somente após autorização, com a tabela vazia e sem dependentes.
-- Preserva produtos, sabores, pedidos, reservas, ledger e histórico.
\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.sabores_estoque_vinculos') IS NULL THEN
    RAISE NOTICE '0129 já ausente; nada a reverter';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.sabores_estoque_vinculos) THEN
    RAISE EXCEPTION 'reversao_bloqueada: existem vinculos persistidos; preservar e avaliar compensacao';
  END IF;
  IF EXISTS (SELECT 1 FROM public.sabores_estoque WHERE produto_id IS NOT NULL) THEN
    RAISE EXCEPTION 'reversao_bloqueada: existe projecao sabores_estoque.produto_id; reconciliar antes';
  END IF;
  IF to_regclass('public.comercial_produto_config') IS NOT NULL
     OR to_regclass('public.comercial_combos') IS NOT NULL
     OR to_regclass('public.comercial_embalagens') IS NOT NULL
     OR to_regclass('public.comercial_operacoes') IS NOT NULL THEN
    RAISE EXCEPTION 'reversao_bloqueada: migrations 0146+ dependentes instaladas; reverter na ordem inversa';
  END IF;
END;
$$;

DROP POLICY IF EXISTS sabores_vinculos_leitura_equipe ON public.sabores_estoque_vinculos;
DROP FUNCTION IF EXISTS public.vincular_sabor_estoque_produto(text, uuid, integer, text, text, boolean);
DROP TABLE IF EXISTS public.sabores_estoque_vinculos;

COMMIT;
\echo REVERSAO_0129_VINCULOS_OK
