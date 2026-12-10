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
