-- E01.1 — configuração de entrega, somente leitura.
SELECT to_jsonb(config) AS config_entrega
FROM public.config_entrega AS config
WHERE id = true;
