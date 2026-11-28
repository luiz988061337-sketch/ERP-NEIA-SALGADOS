# Proposta de permissões individualizadas — homologação funcional da Fase 1

Data: 28/11/2026
Destino: `lflzlcqinarrcgncafol`
Estado: **conta administrativa autorizada e verificada; conta de atendente ainda pendente de indicação pelo proprietário.**

A matriz completa e as regras que não mudaram estão em
[consolidação operacional](consolidacao-operacional-fase1.md). A execução
administrativa está registrada em
[auditoria das capacidades](auditoria-capacidades-admin-2026-11-28.md). Os passos
para o proprietário criar a conta de atendente estão em
[instruções da conta de atendente](instrucoes-conta-atendente-homologacao.md).

## Situação real conferida

| Item | Situação |
| --- | --- |
| Conta administrativa `8a788a93-0ecf-483e-a402-cc09f84fcd9c` | papel `admin`; capacidades `receber_pagamento`, `executar_financeiro` e `conferir_caixa` |
| `executar_financeiro` | concedido à conta administrativa existente |
| `conferir_caixa` | concedido à conta administrativa existente |
| Papel `atendente` | inexistente em homologação |
| Conta Auth de atendente | não indicada pelo proprietário |
| Papel `financeiro` | não criado para esta validação |

## 1. Administrador de homologação — executado

Foram concedidas **somente** `executar_financeiro` e `conferir_caixa` à conta
administrativa já existente, após confirmação de identidade por leitura e com
auditoria registrada. O papel `admin` e a capacidade `receber_pagamento` foram
preservados. Nenhuma outra conta, papel ou capacidade foi alterada.

Isso habilita suprimento, sangria, abertura, fechamento e conferência de caixa
na validação com a conta administrativa.

## 2. Atendente real — pendente de UUID

O proprietário precisa criar uma conta exclusiva de homologação e informar somente
o UUID. Para essa conta, a permissão prevista é:

- papel `atendente` em `public.user_roles`;
- capacidade `receber_pagamento` em `neia_operacao.financeiro_capacidades`;
- **nenhuma** capacidade de caixa: a guarda de `registrar_movimento_caixa`
  continua exigindo papel `admin`/`financeiro` e `executar_financeiro`.

Testar o PDV apenas com a conta Admin **não** substitui este cenário. Nenhuma
credencial será criada ou recebida pelo agente.

## 3. Financeiro — fora do mínimo

Não há conta indicada nem necessidade de criar papel `financeiro` para validar a
Fase 1. Se o proprietário desejar cobrir esse perfil, a decisão deve ser
separada, com conta e capacidades indicadas explicitamente.

## Minuta SQL pendente — NÃO EXECUTAR sem o UUID

O trecho abaixo é rascunho documental. `<CONTA_ATENDENTE>` deve ser substituído
apenas pelo UUID informado pelo proprietário. Nenhum e-mail, senha ou segredo
deve ser registrado. A parte administrativa já foi executada e não deve ser
reaplicada.

```sql
-- Somente após o proprietário informar o UUID da conta de homologação.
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
```

`concedido_por` usa a conta administrativa existente porque ela já é um usuário
Auth real em homologação; não é uma credencial.

## Execução futura — barreiras obrigatórias

Para a conta de atendente, somente após autorização e UUID informado:

1. salvar a minuta aprovada em arquivo local e revisar o diff;
2. simular sem `--confirmar`, com destino declarado:
   `npm run sql:homolog -- --arquivo <minuta> --project-ref lflzlcqinarrcgncafol`;
3. aplicar com `--confirmar`, um arquivo por vez, registrando a saída;
4. conferir papel e capacidade finais por leitura;
5. manter `VITE_FF_PDV_CONTRATO_0144` desligada até migrations, grants,
   publicação e remoção do fallback estarem coordenados;
6. não promover produção nem criar novo deploy sem autorização específica.

A etapa administrativa foi concluída com essas barreiras. A etapa de atendente,
a reconciliação do histórico de migrations e a publicação da flag 0144 continuam
sem execução.
