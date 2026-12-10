# E02.12.4.3 — janela de homologação

## Pré-condições

- Destino único do banco: `lflzlcqinarrcgncafol`. O projeto de produção fica excluído.
- Obter um backup PostgreSQL 17 atualizado pelo procedimento autenticado com TLS e sessão somente leitura. Guardar dump, papéis sem senhas, inventário, listagem e hashes em pasta privada fora do Git.
- Restaurar em instância nova e descartável. Comparar schema, histórico de migrations, dados, funções, gatilhos, proprietários, papéis, ACLs, RLS, extensões, dependências e catálogo. Documentar objetos gerenciados que não possam ser restaurados e comprovar os contratos afetados.
- Conferir as definições da 0144/0145 antes e depois do ensaio. Hash publicado da 0145: `811ecf6606108cbea0c7c42e5da36fff`.
- Validar o pacote com a aplicação publicada e com o candidato. Confirmar 26 sabores, 25 combos com as composições e preços da E02.5/E02.9, sete kits inativos, três refrigerantes, quatro embalagens, modalidades aprovadas, FT-001 com 1.600 unidades e dados registrados da FT-002.

## Aplicação após autorização

1. Preparar **uma única transação** pela gestão autenticada, com as migrations `0156 → 0157 → 0158 → 0159 → 0160 → 0161 → 0162`. Verificar previamente projeto, banco, papel, versão inicial, hashes dos arquivos, identidade das RPCs publicadas e assinatura dos objetos afetados. O empacotamento deve retirar somente os delimitadores externos de transação já presentes em cada migration e registrar versões e evidência na própria transação. Assim, os estados intermediários das guardas e ACLs ficam invisíveis a outras sessões. Qualquer divergência interrompe toda a transação. Exercitar o pacote exato na restauração antes da janela.
2. Validar estoque, fichas, receitas e CMV com permissões de cada perfil, sem usar dados comerciais para testes. Confirmar os contratos legados requeridos pelo Preview anterior.
3. Publicar manualmente o candidato em Preview, com as barreiras de ambiente ativas e modo demonstração desativado. Usar a branch `resgate-visual-h01-h07-codex` e manter o [alias oficial](https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app). Fazer o aceite autenticado antes de trocar o destino do alias.

## Reversão

- Preservar o destino anterior do alias e os hashes da aplicação e do banco.
- Se o candidato falhar, suspender o fluxo afetado, retornar o alias ao Preview anterior e conferir a compatibilidade já ensaiada.
- Se a falha for no banco, manter trilhas, custos históricos, versões, movimentos e eventos de CMV. Preparar e ensaiar correção incremental com as guardas atuais de autorização e imutabilidade. A aplicação integral de versões antigas de funções pode reintroduzir as falhas corrigidas.
- Usar o snapshot para recuperar evidência e testar a correção. Qualquer restauração destrutiva exigiria autorização específica e reconciliação das escritas posteriores.

## Integração de CMV para aprovação

A `0159` aceita pedido inteiro com status `entregue` e `entregue_em` ou `retirado_em` persistido. Os pontos para integração ficam após confirmação das RPCs `confirmar_entrega` e `confirmar_retirada`. A preparação deve reler o pedido gravado, tratar entrega e retirada como o mesmo reconhecimento por pedido e reutilizar uma identidade estável derivada do pedido. O executor exige papel autorizado pela 0159. Motoboy e atendente não devem receber permissão de escrita no CMV por causa do aceite de entrega. Registrar e repetir o reconhecimento de forma idempotente, sem interferir no caixa nem desfazer a entrega caso o reconhecimento precise de recuperação. A ativação e a política de estorno, devolução e entregas parciais ficam pendentes de aprovação.

## Resultado sobre a base publicada de 10/12

A restauração fiel contém `admin`, `producao`, `motoboy`, `cliente`, `atendente` e `financeiro` em `public.app_role`. A migration histórica `0079_area_contador.sql` adiciona `contador` e define políticas da área contábil. Ela está na cadeia sintética usada pelo ensaio anterior. Na homologação restaurada não há o valor nem o registro `0079` consultado. A evidência de persistência E02.12.4.1 prevê leitura financeira para esse perfil, sem comprovar autorização para ativá-lo neste projeto.

As migrations inéditas `0159` e `0160` resolvem o valor a partir do tipo existente. A condição de contador é falsa quando o valor está ausente. Quando existir, permanece a checagem de associação existente via `has_role`. A cadeia mantém os acessos de admin, financeiro e produção e conserva a mesma ordem em transação única. Uma futura autorização específica para ativar o contador exigiria etapa aditiva, idempotente e confirmada em transação anterior às políticas que consumam o novo valor. A reversão desta etapa não precisa alterar o enum.

O preflight na cópia fiel confirmou o tipo, os papéis de conexão, as extensões, a assinatura de fabricação, os contratos de autenticação, conversão, reservas e pedidos de teste, o worker privado e o gatilho de consumo. Detectou a ausência de `preco_historico`, dependência da `0076`. A `0162` bloqueia alteração de preço antes da escrita quando essa tabela não está instalada. A restauração também não possui `precificacao_config`. Ativar o contrato de precificação exige tratar essa fundação separadamente e ensaiar as políticas correspondentes. A mesma chave original também é condição para recuperar uma operação de resultado incerto: compras e perdas ainda guardam a chave na memória da tela.

A cadeia aplicou na restauração descartável e as duas suítes SQL passaram. A comparação antes e depois preservou o catálogo comercial e as definições financeiras consultadas. A prova adicional sob `authenticated` confirmou que admin conserva acesso e usuário sem papel recebe recusa. Na prova FEFO, a primeira chamada foi confirmada com a resposta descartada. Após fechar a sessão, a nova conexão repetiu a mesma chave e confirmou um único movimento, saldo 90 e custo histórico 15 em fixture descartável. O ensaio cobre o reenvio de banco, sem demonstrar a recuperação da chave após recarregar a tela.

O complemento Storage exportou 4/4 objetos do inventário de 10/12. Tamanho e SHA-256 local conferiram para todos. Um objeto tinha ETag MD5 no inventário e coincidiu. Os outros três não tinham ETag MD5 comparável. O arquivo privado `sha256-pacote-integrado-20261210.json` vincula os dois manifestos.

## Complemento 0163

Na base restaurada, a coluna `produtos.tempo_mao_obra_min` já existia, mas as duas tabelas da `0076` estavam ausentes. A `0163` regulariza apenas a fundação de precificação, mantém a configuração de uma linha e reaproveita as definições históricas. Admin e Financeiro podem ler e editar a configuração. O contrato publicado de escrita de preço em `produtos` continua restrito a Admin. O histórico recebe preço anterior, novo, data e ator na mesma transação da RPC `aplicar_preco_com_historico`. A restauração comprovou recusa de leitura e escrita sem papel, rollback de preço quando falha a inserção no histórico e apenas uma atualização quando duas sessões disputam o mesmo preço anterior.

Compras, perdas e fabricação usam as RPCs originais através do recibo transacional da `0163`. O recibo privado vincula UUID, ator, tipo, SHA-256 dos dados e a resposta confirmada. A consulta exige o ator original e o papel operacional aplicável. O navegador guarda UUID e impressão digital apenas enquanto houver pendência. O bloqueio entre abas e o lock transacional da chave protegem o reenvio. Uma resposta ausente deixa a operação pendente de conferência. A simulação de preço segue independente.

A cadeia `0156 → 0157 → 0158 → 0159 → 0160 → 0161 → 0162` fica na primeira transação. A `0163` é confirmada em uma transação complementar antes de trocar o Preview. No ensaio, a primeira cadeia já tinha sido aplicada à restauração fiel de 10/12. A última migration e as regressões foram executadas nessa mesma cópia. As evidências do backup integrado foram reaproveitadas.

Em reversão, retornar o alias ao Preview anterior. Conservar a configuração, os preços, o histórico e os recibos. Toda correção de banco usa migration incremental com preservação das chaves e respostas já gravadas. Conferir pendências no Preview candidato antes de suspender o fluxo.

A prova no Chrome montou a tela real de Insumos com ponte HTTP local para a RPC da cópia descartável. O teste descartou a resposta depois do COMMIT, fechou e reabriu a aba, recarregou a tela e observou a consulta do recibo sem nova baixa. Duas abas concorrentes produziram apenas uma gravação. Compras e fabricação foram verificadas nas RPCs reais e na ligação com o mesmo fluxo de recuperação, sem sessão completa dessas duas telas no navegador.
