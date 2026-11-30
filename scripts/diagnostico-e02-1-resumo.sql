-- E02.1 — leitura exclusiva em homologação. Uma única linha JSON, somente SELECT.
SELECT jsonb_pretty(
  jsonb_build_object(
    'sabores', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'chave', s.chave,
          'categoria', s.categoria,
          'nome', s.nome,
          'ordem', s.ordem,
          'vinculado', s.produto_id IS NOT NULL
        ) ORDER BY s.ordem
      )
      FROM public.sabores_estoque s
    ),
    'indicadores', (
      SELECT jsonb_build_object(
        'sabores_total', (SELECT count(*) FROM public.sabores_estoque),
        'sabores_vinculados', (SELECT count(*) FROM public.sabores_estoque WHERE produto_id IS NOT NULL),
        'sabores_pendentes', (SELECT count(*) FROM public.sabores_estoque WHERE produto_id IS NULL),
        'produtos_total', (SELECT count(*) FROM public.produtos)
      )
    ),
    'produtos', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'nome', p.nome,
          'tipo_venda', p.tipo_venda,
          'disponivel', p.disponivel,
          'preco', p.preco
        ) ORDER BY p.nome
      )
      FROM public.produtos p
    ),
    'migrations', (
      SELECT jsonb_agg(m.version ORDER BY m.version)
      FROM supabase_migrations.schema_migrations m
    ),
    'pedido_1022', (
      SELECT jsonb_build_object(
        'numero', ped.numero,
        'status', ped.status::text,
        'total', ped.total,
        'created_at', ped.created_at,
        'itens', (
          SELECT jsonb_agg(
            jsonb_build_object(
              'nome', pi.nome,
              'quantidade', pi.quantidade,
              'preco_unitario', pi.preco_unitario,
              'produto_id', pi.produto_id
            ) ORDER BY pi.nome
          )
          FROM public.pedido_itens pi
          WHERE pi.pedido_id = ped.id
        ),
        'componentes', (
          SELECT jsonb_agg(
            jsonb_build_object(
              'item', pi.nome,
              'quantidade', pic.quantidade,
              'produto', prod.nome
            ) ORDER BY pi.nome, prod.nome
          )
          FROM public.pedido_itens pi
          LEFT JOIN public.pedido_item_componentes pic ON pic.pedido_item_id = pi.id
          LEFT JOIN public.produtos prod ON prod.id = pic.produto_id
          WHERE pi.pedido_id = ped.id
        ),
        'reservas', (
          SELECT jsonb_agg(
            jsonb_build_object(
              'status', r.status,
              'quantidade', r.quantidade,
              'produto', prod.nome,
              'lote', l.codigo
            ) ORDER BY prod.nome
          )
          FROM public.reservas_estoque r
          LEFT JOIN public.produtos prod ON prod.id = r.produto_id
          LEFT JOIN public.lotes l ON l.id = r.lote_id
          WHERE r.pedido_id = ped.id
        ),
        'movimentacoes', (
          SELECT jsonb_agg(
            jsonb_build_object(
              'tipo', m.tipo::text,
              'quantidade', m.quantidade,
              'produto', prod.nome,
              'lote', l.codigo
            ) ORDER BY m.created_at
          )
          FROM public.estoque_movimentacoes m
          LEFT JOIN public.produtos prod ON prod.id = m.produto_id
          LEFT JOIN public.lotes l ON l.id = m.lote_id
          WHERE m.referencia_id = ped.id
        )
      )
      FROM public.pedidos ped
      WHERE ped.numero = 1022
    ),
    'integridade', (
      SELECT jsonb_build_object(
        'pedidos', (SELECT count(*) FROM public.pedidos),
        'total_pedidos', (SELECT coalesce(sum(total), 0) FROM public.pedidos),
        'pedido_itens', (SELECT count(*) FROM public.pedido_itens),
        'componentes', (SELECT count(*) FROM public.pedido_item_componentes),
        'reservas', (SELECT count(*) FROM public.reservas_estoque),
        'consumos_reserva', (SELECT count(*) FROM public.reserva_consumos),
        'lotes', (SELECT count(*) FROM public.lotes),
        'movimentacoes_estoque', (SELECT count(*) FROM public.estoque_movimentacoes),
        'fichas_tecnicas', (SELECT count(*) FROM public.fichas_tecnicas),
        'ficha_itens', (SELECT count(*) FROM public.ficha_itens),
        'caixa_sessoes', (SELECT count(*) FROM public.caixa_sessoes),
        'pedido_pagamento_eventos', (SELECT count(*) FROM public.pedido_pagamento_eventos),
        'contas', (SELECT count(*) FROM public.contas),
        'extratos', (SELECT count(*) FROM public.extratos),
        'conta_pagamento_eventos', (SELECT count(*) FROM public.conta_pagamento_eventos)
      )
    )
  )
) AS resultado;
