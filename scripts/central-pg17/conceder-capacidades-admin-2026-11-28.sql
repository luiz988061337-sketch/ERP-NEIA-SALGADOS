-- Concessão individualizada autorizada em 28/11/2026, exclusivamente em
-- homologação lflzlcqinarrcgncafol, para a conta administrativa existente.
-- Apenas INSERT de duas capacidades. Nenhum papel, usuário, senha, capacidade
-- de outra conta ou registro de negócio é alterado. Nenhuma migration é aplicada.
BEGIN;
SET LOCAL lock_timeout = '5s';

INSERT INTO neia_operacao.financeiro_capacidades
  (usuario, capacidade, concedido_por, motivo)
VALUES
  ('8a788a93-0ecf-483e-a402-cc09f84fcd9c', 'executar_financeiro',
   '8a788a93-0ecf-483e-a402-cc09f84fcd9c',
   'Homologacao Fase 1: operacao de caixa na conta administrativa existente, autorizada pelo proprietario em 28/11/2026'),
  ('8a788a93-0ecf-483e-a402-cc09f84fcd9c', 'conferir_caixa',
   '8a788a93-0ecf-483e-a402-cc09f84fcd9c',
   'Homologacao Fase 1: conferencia final de caixa na conta administrativa existente, autorizada pelo proprietario em 28/11/2026')
ON CONFLICT (usuario, capacidade) DO NOTHING;

COMMIT;
