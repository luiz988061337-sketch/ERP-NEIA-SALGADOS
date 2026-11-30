/**
 * Banco de ensaio LOCAL do layout do PDV (E01.1), servido somente por
 * `scripts/e01-1-pdv-layout-interface.test.mjs`. Usa o componente real `PDV`
 * com catálogo/sessão/shell substituídos por dublês em memória. Não faz parte
 * do build publicado e não acessa rede, banco ou produção.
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
import "../styles.css";
import "../erp-dark.css";
import "../l1-a-legibilidade.css";

// A moldura do PDV em produção é aplicada em html/body.erp-admin; o ensaio
// replica essa classe para medir exatamente a mesma cadeia de altura/overflow.
document.documentElement.classList.add("erp-admin");
document.body.classList.add("erp-admin");

const IMAGEM =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='160'%3E%3Crect width='240' height='160' fill='%2310171d'/%3E%3C/svg%3E";

const PRODUTOS = [
  ["Coxinha de Frango", "cat-fritos", 9.9],
  ["Bolinha de Queijo", "cat-fritos", 8.5],
  ["Esfiha de Carne", "cat-assados", 11.5],
  ["Pão de Alho", "cat-assados", 7.9],
  ["Passatempo", "cat-assados", 10.2],
  ["Pastel de Carne", "cat-pasteis", 9.5],
  ["Mini Salgado Congelado", "cat-congelados", 44.9],
  ["Kit Reunião 50 Mini", "cat-combos", 94.9],
].map(([nome, categoria_id, preco], indice) => ({
  id: `33333333-3333-4333-8333-${String(indice).padStart(12, "0")}`,
  nome: String(nome),
  categoria_id: String(categoria_id),
  preco: Number(preco),
  disponivel: true,
  destaque: false,
  tipo_venda: "unidade",
  imagem_url: IMAGEM,
}));

const CATEGORIAS = [
  { id: "cat-fritos", slug: "fritos", nome: "Fritos" },
  { id: "cat-assados", slug: "assados", nome: "Assados" },
  { id: "cat-pasteis", slug: "pastel", nome: "Pastéis" },
  { id: "cat-congelados", slug: "congelados", nome: "Congelados" },
  { id: "cat-combos", slug: "combos", nome: "Combos" },
];

function BancoDeEnsaio() {
  // Reproduz a cadeia real de src/routes/__root.tsx para /pdv: a moldura
  // externa, o <main> e, dentro dele, o AdminShell verdadeiro renderizado pela
  // própria rota PDV (sem dublê de shell).
  return (
    <div className="pdv-app-frame flex min-h-screen flex-col">
      <main className="flex-1">
        <PDV preview={false} produtosInjetados={PRODUTOS} categoriasInjetadas={CATEGORIAS} />
        <Toaster position="top-center" richColors />
      </main>
    </div>
  );
}

const raiz = createRootRoute({ component: () => <Outlet /> });
const rota = createRoute({ getParentRoute: () => raiz, path: "/", component: BancoDeEnsaio });
const rotaCuringa = createRoute({
  getParentRoute: () => raiz,
  path: "$",
  component: BancoDeEnsaio,
});
const router = createRouter({
  routeTree: raiz.addChildren([rota, rotaCuringa]),
  context: undefined!,
});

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
