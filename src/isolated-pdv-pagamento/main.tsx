/**
 * Banco de ensaio LOCAL do formulário real do PDV.
 *
 * Não faz parte do build publicado: é servido somente pelo servidor de testes
 * `scripts/pdv-estado-pagamento-interface.test.mjs`, com sessão, Supabase e
 * shell substituídos por dublês em memória. O componente `PDV` e o adaptador
 * atômico são os reais.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { Toaster } from "sonner";

import { PDV } from "@/routes/pdv";
import { BUILD_PDV_CONTRATO_0144 } from "@/lib/corte";
import { ATTESTACAO_PDV_0144 } from "@/lib/pdv-venda-atomica";
import "../styles.css";
import "../erp-dark.css";
import "../l1-a-legibilidade.css";

Object.assign(window as unknown as Record<string, unknown>, {
  __PDV_FLAG_0144__: BUILD_PDV_CONTRATO_0144,
  __PDV_ATTESTACAO_0144__: ATTESTACAO_PDV_0144,
});

const PRODUTOS = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    nome: "Kit Reunião 50 Mini",
    categoria_id: "categoria-kits",
    preco: 94.9,
    disponivel: true,
    destaque: true,
    tipo_venda: "unidade",
  },
];

const CATEGORIAS = [{ id: "categoria-kits", slug: "combos", nome: "Kits para Festa" }];

function BancoDeEnsaio() {
  return (
    <>
      <PDV preview={false} produtosInjetados={PRODUTOS} categoriasInjetadas={CATEGORIAS} />
      <Toaster position="top-center" richColors />
    </>
  );
}

const raiz = createRootRoute({ component: () => <Outlet /> });
const rota = createRoute({
  getParentRoute: () => raiz,
  path: "/",
  component: BancoDeEnsaio,
});
const rotaCuringa = createRoute({
  getParentRoute: () => raiz,
  path: "$",
  component: BancoDeEnsaio,
});

const router = createRouter({
  routeTree: raiz.addChildren([rota, rotaCuringa]),
  context: undefined!,
});

// Este banco não registra o router no módulo @tanstack/react-router: a
// aplicação já possui `src/routeTree.gen.ts` como fonte única dos tipos de
// navegação. Registrar aqui substituiria essa tipagem e quebraria o typecheck
// de todas as rotas do ERP durante a validação do componente real.

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
