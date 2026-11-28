-- SOMENTE LEITURA. Confirma a identidade da conta administrativa de homologação
-- sem imprimir e-mail, senha, token ou qualquer credencial.
SELECT jsonb_pretty(jsonb_build_object(
  'conta', u.id,
  'existe', true,
  'papeis', (SELECT coalesce(jsonb_agg(r.role ORDER BY r.role), '[]'::jsonb)
             FROM public.user_roles r WHERE r.user_id = u.id),
  'capacidades', (SELECT coalesce(jsonb_agg(c.capacidade ORDER BY c.capacidade), '[]'::jsonb)
                  FROM neia_operacao.financeiro_capacidades c WHERE c.usuario = u.id),
  'tem_admin', EXISTS (SELECT 1 FROM public.user_roles r
                       WHERE r.user_id = u.id AND r.role = 'admin'),
  'tem_receber_pagamento', EXISTS (SELECT 1 FROM neia_operacao.financeiro_capacidades c
                                   WHERE c.usuario = u.id AND c.capacidade = 'receber_pagamento'),
  'tem_executar_financeiro', EXISTS (SELECT 1 FROM neia_operacao.financeiro_capacidades c
                                     WHERE c.usuario = u.id AND c.capacidade = 'executar_financeiro'),
  'tem_conferir_caixa', EXISTS (SELECT 1 FROM neia_operacao.financeiro_capacidades c
                                WHERE c.usuario = u.id AND c.capacidade = 'conferir_caixa')
)) AS info
FROM auth.users u
WHERE u.id = '8a788a93-0ecf-483e-a402-cc09f84fcd9c'
  AND u.deleted_at IS NULL;
