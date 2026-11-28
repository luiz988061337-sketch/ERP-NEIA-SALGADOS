# Proposta de permissões individualizadas — homologação funcional da Fase 1

Data: 28/11/2026
Destino pretendido: `lflzlcqinarrcgncafol`
Estado: **proposta local. Nenhuma permissão, papel ou usuário foi criado, alterado ou removido remotamente nesta retomada.**

A matriz completa e as regras que não mudaram estão em
[consolidação operacional](consolidacao-operacional-fase1.md). Este documento
só torna explícitas as decisões que ainda dependem de autorização do
proprietário.

## Situação real conhecida

| Item | Situação |
| --- | --- |
| Conta administrativa `8a788a93-0ecf-483e-a402-cc09f84fcd9c` | papel `admin`; somente capacidade `receber_pagamento` |
| `executar_financeiro` | ausente na conta administrativa |
| `conferir_caixa` | ausente |
| Papel `atendente` | inexistente em homologação |
| Conta Auth de atendente | não indicada pelo proprietário |
| Papel `financeiro` | não criado para esta validação |

## Proposta mínima por perfil

### 1. Administrador de homologação — necessário para testar caixa

Conceder **somente** `executar_financeiro` à conta administrativa já existente.
Isso habilita suprimento, sangria, abertura e fechamento de caixa sem ampliar
papel, criar usuário ou tocar em produção. `conferir_caixa` só deve ser incluído
se o proprietário quiser exercitar explicitamente a conferência final.

### 2. Atendente real — necessário para validar o perfil da Central

O proprietário precisa indicar o UUID da conta Auth de atendente. Para essa
conta, a proposta é:

- papel `atendente` em `public.user_roles`;
- capacidade `receber_pagamento` em `neia_operacao.financeiro_capacidades`;
- **nenhuma** capacidade de caixa: a guarda de `registrar_movimento_caixa`
  continua exigindo papel `admin`/`financeiro` e `executar_financeiro`.

Testar o PDV apenas com a conta Admin **não** substitui este cenário.

### 3. Financeiro — fora do mínimo

Não há conta indicada nem necessidade de criar papel `financeiro` para validar a
Fase 1. Se o proprietário desejar cobrir esse perfil, a decisão deve ser
separada, com conta e capacidades indicadas explicitamente.

## Minutas SQL — NÃO EXECUTAR sem autorização

Os trechos abaixo são rascunho documental. `<CONTA_ATENDENTE>` deve ser
substituído apenas pelo UUID informado pelo proprietário. Nenhum e-mail, senha ou
segredo deve ser registrado.

```sql
-- 1. Administrador existente — caixa
INSERT INTO neia_operacao.financeiro_capacidades
  (usuario, capacidade, concedido_por, motivo)
VALUES
  ('8a788a93-0ecf-483e-a402-cc09f84fcd9c', 'executar_financeiro',
   '8a788a93-0ecf-483e-a402-cc09f84fcd9c',
   'Homologacao Fase 1: operacao de caixa com conta administrativa existente')
ON CONFLICT (usuario, capacidade) DO NOTHING;

-- 2. Atendente indicado pelo proprietário — somente recebimento
INSERT INTO public.user_roles (user_id, role)
VALUES ('<CONTA_ATENDENTE>', 'atendente'::public.app_role)
ON CONFLICT DO NOTHING;

INSERT INTO neia_operacao.financeiro_capacidades
  (usuario, capacidade, concedido_por, motivo)
VALUES
  ('<CONTA_ATENDENTE>', 'receber_pagamento',
   '8a788a93-0ecf-483e-a402-cc09f84fcd9c',
   'Homologacao Fase 1: validacao do perfil de atendente na Central')
ON CONFLICT (usuario, capacidade) DO NOTHING;

-- 3. Opcional, somente se autorizado: conferência final pelo administrador
INSERT INTO neia_operacao.financeiro_capacidades
  (usuario, capacidade, concedido_por, motivo)
VALUES
  ('8a788a93-0ecf-483e-a402-cc09f84fcd9c', 'conferir_caixa',
   '8a788a93-0ecf-483e-a402-cc09f84fcd9c',
   'Homologacao Fase 1: conferencia final de caixa')
ON CONFLICT (usuario, capacidade) DO NOTHING;
```

`concedido_por` usa a conta administrativa existente porque ela já é um usuário
Auth real em homologação; não é uma credencial.

## Execução futura — barreiras obrigatórias

Somente após autorização expressa por escrito:

1. salvar a minuta aprovada em arquivo local e revisar o diff;
2. simular sem `--confirmar`, com destino declarado:
   `npm run sql:homolog -- --arquivo <minuta> --project-ref lflzlcqinarrcgncafol`;
3. aplicar com `--confirmar`, um arquivo por vez, registrando a saída;
4. conferir as capacidades e papéis finais por leitura;
5. manter `VITE_FF_PDV_CONTRATO_0144` desligada até migrations, grants,
   publicação e remoção do fallback estarem coordenados;
6. não promover produção nem criar novo deploy sem autorização específica.

Nenhuma dessas etapas foi executada nesta retomada.
