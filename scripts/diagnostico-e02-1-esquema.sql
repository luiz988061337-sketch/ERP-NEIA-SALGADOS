-- E02.1 — leitura exclusiva de esquema em homologação.
-- Nenhuma escrita, nenhuma migration, nenhum dado de produção.
SELECT
  table_name,
  column_name,
  data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    table_name ILIKE '%pedido%'
    OR table_name ILIKE '%reserva%'
    OR table_name ILIKE '%lote%'
    OR table_name ILIKE '%ledger%'
    OR table_name ILIKE '%moviment%'
    OR table_name ILIKE '%sabor%'
    OR table_name ILIKE '%combo%'
    OR table_name ILIKE '%ficha%'
    OR table_name ILIKE '%produto%'
    OR table_name ILIKE '%receb%'
    OR table_name ILIKE '%caixa%'
  )
ORDER BY table_name, ordinal_position;
