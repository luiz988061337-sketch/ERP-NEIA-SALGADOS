# Auditoria da concessão de capacidades administrativas

Data: 28/11/2026
Destino: homologação `lflzlcqinarrcgncafol`
Autorização: proprietário, exclusivamente para a conta administrativa existente

## Conta conferida antes da escrita

Consulta somente leitura:
`scripts/central-pg17/verificar-admin-homolog-2026-11-28.sql`.

| Item | Antes |
| --- | --- |
| Conta Auth | `8a788a93-0ecf-483e-a402-cc09f84fcd9c` |
| Existência | confirmada, não excluída |
| Papéis | `admin` |
| Capacidades | `receber_pagamento` |
| `executar_financeiro` | ausente |
| `conferir_caixa` | ausente |

Nenhum e-mail, senha, token ou outra credencial foi impresso ou registrado.

## Escrita autorizada

Arquivo auditado:
`scripts/central-pg17/conceder-capacidades-admin-2026-11-28.sql`.

Sequência executada com destino declarado e variáveis de terminal sanitizadas:

1. `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` — ✔;
2. leitura de identidade com `--confirmar` — ✔;
3. simulação sem `--confirmar` — ✔, nada executado;
4. aplicação com `--confirmar` — ✔, exit 0;
5. nova leitura de identidade — ✔.

A escrita contém somente dois `INSERT` com `ON CONFLICT (usuario, capacidade)
DO NOTHING`. `concedido_por` registra a própria conta administrativa existente;
`motivo` registra a autorização do proprietário em 28/11/2026. Não houve
`UPDATE`, `DELETE`, criação de usuário, alteração de papel, alteração em outra
conta ou gravação em produção.

## Estado conferido depois da escrita

| Item | Depois |
| --- | --- |
| Papéis | `admin` (preservado) |
| Capacidades | `conferir_caixa`, `executar_financeiro`, `receber_pagamento` |
| `admin` | presente |
| `receber_pagamento` | preservado |
| `executar_financeiro` | concedido |
| `conferir_caixa` | concedido |

## Limites

- Nenhum papel `atendente` ou `financeiro` foi criado.
- Nenhuma conta ainda não identificada recebeu permissão.
- Nenhuma capacidade foi removida.
- Nenhuma migration, flag ou deploy foi alterado nesta etapa.
- Produção `ruioyioynwwwiqbjznoa` permanece intocada.
