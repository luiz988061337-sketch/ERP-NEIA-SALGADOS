-- E02.1 — leitura exclusiva em homologação. Somente SELECT.
-- Cadastro canônico dos sabores e indicadores de vínculo.
SELECT
  chave,
  categoria,
  nome,
  ordem,
  (produto_id IS NOT NULL) AS vinculado
FROM public.sabores_estoque
ORDER BY ordem;

SELECT
  (SELECT count(*) FROM public.sabores_estoque) AS sabores_total,
  (SELECT count(*) FROM public.sabores_estoque WHERE produto_id IS NOT NULL) AS sabores_vinculados,
  (SELECT count(*) FROM public.sabores_estoque WHERE produto_id IS NULL) AS sabores_pendentes,
  (SELECT count(*) FROM public.produtos) AS produtos_total;

-- Histórico de migrations aplicadas.
SELECT version
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- Pedido 1022 e itens comerciais.
WITH p AS (
  SELECT id, numero, status, total, created_at
  FROM public.pedidos
  WHERE numero = 1022
)
SELECT
  p.numero,
  p.status,
  p.total,
  p.created_at,
  pi.nome AS item_nome,
  pi.quantidade,
  pi.preco_unitario,
  pi.produto_id
FROM p
LEFT JOIN public.pedido_itens pi ON pi.pedido_id = p.id
ORDER BY pi.nome;

-- Composição operacional gravada para o pedido 1022.
WITH p AS (
  SELECT id
  FROM public.pedidos
  WHERE numero = 1022
)
SELECT
  pic.quantidade,
  prod.nome AS sabor_ou_produto,
  pi.nome AS item_comercial
FROM p
JOIN public.pedido_itens pi ON pi.pedido_id = p.id
LEFT JOIN public.pedido_item_componentes pic ON pic.pedido_item_id = pi.id
LEFT JOIN public.produtos prod ON prod.id = pic.produto_id
ORDER BY pi.nome, prod.nome;

-- Reservas e movimentações físicas do pedido 1022.
WITH p AS (
  SELECT id
  FROM public.pedidos
  WHERE numero = 1022
)
SELECT
  'reserva' AS origem,
  r.status,
  r.quantidade,
  prod.nome AS produto,
  l.codigo AS lote
FROM p
JOIN public.reservas_estoque r ON r.pedido_id = p.id
LEFT JOIN public.produtos prod ON prod.id = r.produto_id
LEFT JOIN public.lotes l ON l.id = r.lote_id
UNION ALL
SELECT
  'movimentacao' AS origem,
  m.tipo::text AS status,
  m.quantidade,
  prod.nome AS produto,
  l.codigo AS lote
FROM p
JOIN public.estoque_movimentacoes m ON m.referencia_id = p.id
LEFT JOIN public.produtos prod ON prod.id = m.produto_id
LEFT JOIN public.lotes l ON l.id = m.lote_id
ORDER BY origem;

-- Integridade agregada após exclusão de produtos comerciais.
SELECT
  (SELECT count(*) FROM public.pedidos) AS pedidos,
  (SELECT coalesce(sum(total), 0) FROM public.pedidos) AS total_pedidos,
  (SELECT count(*) FROM public.pedido_itens) AS pedido_itens,
  (SELECT count(*) FROM public.pedido_item_componentes) AS componentes,
  (SELECT count(*) FROM public.reservas_estoque) AS reservas,
  (SELECT count(*) FROM public.reserva_consumos) AS consumos_reserva,
  (SELECT count(*) FROM public.lotes) AS lotes,
  (SELECT count(*) FROM public.estoque_movimentacoes) AS movimentacoes,
  (SELECT count(*) FROM public.fichas_tecnicas) AS fichas_tecnicas,
  (SELECT count(*) FROM public.ficha_itens) AS ficha_itens;

-- Inventário de tabelas para localizar o ledger financeiro, se houver.
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;
