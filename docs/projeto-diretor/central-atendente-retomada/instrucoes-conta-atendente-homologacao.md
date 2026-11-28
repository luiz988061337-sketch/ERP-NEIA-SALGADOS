# Instruções para criar a conta de atendente de homologação

Destino exclusivo: Supabase de homologação `lflzlcqinarrcgncafol`.
Produção `ruioyioynwwwiqbjznoa`: **não usar**.

Esta conta é necessária apenas para validar a Central da Atendente na Fase 1.
Ela ainda **não foi criada** e nenhuma permissão será concedida antes de o
proprietário informar o UUID.

## Passos para o proprietário

1. Acesse o painel do projeto de homologação:
   <https://supabase.com/dashboard/project/lflzlcqinarrcgncafol/auth/users>.
2. Em **Authentication → Users**, escolha **Add user / Invite user**.
3. Use um e-mail exclusivo de homologação e uma senha definida por você.
   Não reutilize a conta administrativa nem qualquer conta de produção.
4. Confirme o usuário criado e copie o **UUID** exibido na lista de usuários.
5. Envie somente esse UUID para a equipe de desenvolvimento.
   **Não envie e-mail, senha, token nem link de convite.**

## O que será feito depois do UUID

Somente após o UUID ser informado por você, será preparada e executada, com
destino declarado e barreira de ambiente, uma concessão mínima:

| Item | Permissão prevista |
| --- | --- |
| Papel | `atendente` em `public.user_roles` |
| Capacidade | `receber_pagamento` em `neia_operacao.financeiro_capacidades` |
| Administração | nenhuma |
| Caixa | nenhuma: sem `executar_financeiro`, sem `conferir_caixa` e sem papel `admin`/`financeiro` |

A conta não poderá abrir, fechar, suprir, sangrar ou conferir caixa. O
recebimento no balcão continua sujeito à capacidade `receber_pagamento`, e a
conferência final/caixa continua exigindo papel e capacidade administrativa.

## O que não fazer

- não criar a conta no projeto de produção;
- não conceder papel `admin` ou `financeiro`;
- não conceder `executar_financeiro` nem `conferir_caixa`;
- não compartilhar credenciais com o agente;
- não usar esta conta para substituir o teste da conta administrativa já
  autorizada — os dois perfis são complementares.
