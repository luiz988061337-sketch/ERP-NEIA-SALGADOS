# E02.3 — Correção da visualização local do checkpoint E02.2

Data: 30/11/2026
Checkpoint esperado: `66b67861c0b95a13f8d4af868ceb72add6ddb657`
Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`
Branch: `consolidacao-visual-funcional-v01`

## Diagnóstico

1. **Porta 8172**: processo `node.exe`, PID 11756, comando
   `"C:\Program Files\nodejs\node.exe" .output/server/index.mjs`, iniciado às
   11:20:16. O diretório servido era o próprio worktree, mas o `.output` era um
   build Nitro antigo (`index.mjs` de 11:16:34, bundle
   `assets/index-BwmLsZTX.js` de 11:16:08).
2. **Descompasso temporal**: o commit E02.2 foi criado às 12:41:23; os fontes
   `pdv.tsx`, `pdv-modalidades.ts` e `seletor-quantidade.tsx` foram gravados entre
   12:09 e 12:36. O servidor em memória e o `.output` em disco eram anteriores a
   todos eles. O bundle servido não continha `Sabor Gourmet`, `Combos prontos`,
   `Refrigerantes`, `seletor-` nem `sugestoes-vinculo`.
3. **Origem do bundle novo**: o build E02.2 já existia em
   `.vercel/output/static/assets/index-JO-gLMaw.js` (12:39), mas o script
   `homologacao-visual-local.mjs` serve `.output`, não `.vercel/output`.
4. **Endereço informado**: `/admin#pdv` **nunca foi a rota do PDV**. Em
   `src/lib/paineis-staff.ts`, `pdv` não pertence a `abasAdmin`; o hash cai em
   `dashboard`. A fonte única do menu (`admin-nav.ts`) registra
   `{ value: "pdv", label: "PDV / Balcão", href: "/pdv" }`. A rota real é
   `http://127.0.0.1:8172/pdv`.

Não havia service worker registrado pelo app nessa rota; os headers já vinham
com `no-store, no-cache, must-revalidate`. O problema era build desatualizado,
não cache do navegador.

## Correção aplicada

- Arquivo de ambiente temporário (fora do git): `neia-e02-2-local.env`, copiado
  de `.vercel/.env.preview.local` com `VITE_FF_PDV_CONTRATO_0144=off`, mantendo
  homologação `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0` e
  `NEIA_AMBIENTE=homologacao`. `.vercel/.env.preview.local` **não foi alterado**.
- `node scripts/homologacao-visual-local.mjs build <env> 8172` — novo `.output`
  com bundle `assets/index-Fuph-cB2.js` (12:52:56), contendo todos os marcadores
  E02.2.
- Processo antigo encerrado e mesmo script executado em modo `servir <env> 8172`.
  O servidor atual (PID 2356) entrega `index-Fuph-cB2.js` em `/admin`, `/pdv` e
  `/api/versao` (`1792429500000`, `cutover-2026-10-19-a1`).

## Verificação na rota real

Navegação com Chrome headless usando uma cópia local do perfil do navegador do
proprietário — sessão existente, nenhum login novo e nenhuma credencial impressa.

- `http://127.0.0.1:8172/admin#pdv`: confirma-se que mostra o dashboard, sem
  “Monte seu Combo”. Não é a rota do PDV.
- `http://127.0.0.1:8172/pdv`: bundle `index-Fuph-cB2.js`; 11 categorias do
  cardápio mais o filtro `Todos` (12 botões `data-testid^="cat-"`):
  `promocoes`, `gourmet`, `monte-combo`, `fritos-50`, `pasteis-50`,
  `assados-50`, `pizzas-50`, `empadas-50`, `congelados`, `combos-prontos`,
  `refrigerantes`. “Monte seu Combo”, “Sabor Gourmet”, “Combos prontos” e
  “Refrigerantes” presentes; 9 cartões de sabores com 9 inputs digitáveis;
  preço `R$ 0,85` permanece apenas nos 5 itens do catálogo remoto de homologação
  (ver pendência abaixo).
- `http://127.0.0.1:8172/admin#produtos`, aba **Combos**: botão exclusivo
  **Cadastrar combo**; tipos `Fixa por sabor` e `Personalizada aprovada`;
  26 sabores oficiais com quantidades digitáveis; totalizador reagiu à digitação
  local de `13` (`0 salgados` → `13 salgados · 0.26 combo(s) de 50`). Nenhum
  formulário foi salvo.
- Aba **Sabores e categorias**: 26 sabores canônicos e 5 sugestões nominais
  pendentes (`bolinho de calabresa`, `bolinho de milho com queijo`,
  `bolinho de queijo`, `coxinha`, `risolis`), cada uma com botão
  **Confirmar sugestão** (não clicado).
- Formulário **Cadastrar produto**: seletor `Vínculo com sabor oficial (manual)`
  com 27 opções (`Sem vínculo` + 26 sabores canônicos), sem inferência
  automática.

As duas URLs funcionais foram abertas no navegador do proprietário:
`/pdv` e `/admin#produtos`.

## Capturas reais (navegação, não renderização isolada)

Pasta `docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas/`:

- `e02-3-admin-hash-pdv-redireciona-dashboard.png`
- `e02-3-pdv-rota-real-categorias.png`
- `e02-3-pdv-rota-real-monte-combo.png`
- `e02-3-cadastro-produtos-vinculacao.png`
- `e02-3-aba-combos-rota-real.png`
- `e02-3-formulario-combo-rota-real.png`
- `e02-3-sabores-e-sugestoes-vinculo.png`
- `e02-3-cadastro-produto-select-vinculo.png`

## Pendência que não depende do build

Os cinco produtos com preço `R$ 0,85` são registros do catálogo no Supabase de
homologação (`bolinho de calabresa`, `bolinho de milho com queijo`,
`bolinho de queijo`, `coxinha`, `risolis`). A E02.3 não alterou esse preço porque
isso exigiria gravação remota, expressamente proibida nesta etapa. A confirmação
manual dos vínculos também permanece pendente e depende da migration `0129`.

## Limites preservados

Sem push, deploy, migration, escrita remota, alteração de flags remotas,
acesso à produção, modo demonstração, mudança de layout ou alteração de
checkpoints anteriores. O commit `66b6786` e a tag
`checkpoint-e02-2-modalidades-vinculos-2026-11-30` permanecem intactos.

## Continuação da implementação E02.3

O novo build local da implementação foi verificado em `/pdv` com o bundle
`assets/index-BZzHemtr.js` e `/api/versao` HTTP 200. O endereço continua
`http://127.0.0.1:8172/`, com `VITE_DEMO_PREVIEW=0` e `0144=off`.

A cópia de perfil usada nas capturas acima teve a sessão expirada durante a nova
rodada e foi redirecionada para `/auth`. Nenhuma credencial foi inserida ou
contornada; as novas capturas autenticadas ficaram pendentes de login manual do
proprietário. As imagens anteriores foram preservadas e não são apresentadas
como evidência visual das mudanças finais. Detalhes e testes estão no relatório
principal do checkpoint E02.3.
