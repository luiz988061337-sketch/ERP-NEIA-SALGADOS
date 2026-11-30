-- E01.1 — configuração da loja, somente leitura.
SELECT to_jsonb(config) AS loja_config
FROM public.loja_config AS config;
