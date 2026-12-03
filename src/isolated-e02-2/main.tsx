/**
 * Banco de ensaio LOCAL das modalidades A–E do PDV (E02.2).
 *
 * Servido somente por scripts/pdv-modalidades-e02-2.test.mjs e pelo script de
 * captura local. Usa o componente real `PDV` com catálogo, sessão e Supabase
 * fictícios em memória. Não faz parte do build publicado, não acessa banco,
 * não grava pedido e não toca em homologação ou produção.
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
import { criarComboTeste } from "@/lib/combo-cadastro";
import { salvarComboLocal, salvarVinculo } from "@/lib/vinculos-operacionais";
import { carregarConfiguracaoModalidades, salvarConfiguracaoModalidades, salvarConfiguracaoProduto } from "@/lib/configuracao-comercial";
import "../styles.css";
import "../erp-dark.css";
import "../l1-a-legibilidade.css";

document.documentElement.classList.add("erp-admin");
document.body.classList.add("erp-admin");

const IMAGEM =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='160'%3E%3Crect width='240' height='160' fill='%2310171d'/%3E%3C/svg%3E";

const id = (numero: number) => `44444444-4444-4444-8444-${String(numero).padStart(12, "0")}`;

const PRODUTOS = [
  ["Coxinha de Frango", "cat-fritos", "fritos", 0.85, 400],
  ["Bolinha de Queijo", "cat-fritos", "fritos", 0.85, 400],
  ["Risoles de Presunto e Queijo", "cat-fritos", "fritos", 0.85, 400],
  ["Croquete", "cat-fritos", "fritos", 0.85, 400],
  ["Kibe", "cat-fritos", "fritos", 0.85, 400],
  ["Pastel de Carne", "cat-pasteis", "pastel", 0.9, 400],
  ["Esfirra de Carne", "cat-assados", "assados", 1, 400],
  ["Enroladinho de Presunto e Queijo", "cat-assados", "assados", 1, 400],
  ["Bolinho de Azeitona", "cat-congelados", "congelados", 1.1, 60],
  ["Coca-Cola 2L", "cat-refrigerantes", "refrigerantes", 18, 24],
  ["Fanta Laranja 2L", "cat-refrigerantes", "refrigerantes", 15, 24],
  ["Vedete Taubaína 2L", "cat-refrigerantes", "refrigerantes", 12, 24],
].map(([nome, categoria_id, slug, preco, estoque], indice) => ({
  id: id(indice),
  nome: String(nome),
  categoria_id: String(categoria_id),
  preco: Number(preco),
  estoque: Number(estoque),
  disponivel: true,
  destaque: false,
  tipo_venda: slug === "congelados" || slug === "refrigerantes" ? "unidade" : "combo_50",
  unidade_medida: "un",
  imagem_url: IMAGEM,
}));

const CATEGORIAS = [
  { id: "cat-fritos", slug: "fritos", nome: "Fritos", combo_preco_unit: 42.5 },
  { id: "cat-pasteis", slug: "pastel", nome: "Mini Pastéis", combo_preco_unit: 45 },
  { id: "cat-assados", slug: "assados", nome: "Assados", combo_preco_unit: 50 },
  { id: "cat-congelados", slug: "congelados", nome: "Congelados" },
  { id: "cat-refrigerantes", slug: "refrigerantes", nome: "Refrigerantes" },
];

/**
 * Estado local de conferência. Nenhuma sugestão é aplicada por inferência: as
 * chaves abaixo reproduzem confirmações explícitas já feitas pelo operador.
 */
localStorage.removeItem("neia.e02.2.vinculos.v1");
localStorage.removeItem("neia.e02.2.combos.v1");
localStorage.removeItem("neia.e02.3.configuracao-produtos.v1");
localStorage.removeItem("neia.e02.3.modalidades.v1");
const modalidadesFixture = carregarConfiguracaoModalidades();
salvarConfiguracaoModalidades({
  ...modalidadesFixture,
  vendaSabor50: { fritos: 42.5, "mini-pasteis": 45, assados: 50, empadas: 54, "mini-pizzas": 54 },
});
const vinculosFixture: Array<[string, number]> = [
  ["coxinha-frango", 0],
  ["bolinha-queijo", 1],
  ["risoles-presunto-queijo", 2],
  ["croquete", 3],
  ["kibe", 4],
  ["pastel-carne", 5],
  ["esfirra-carne", 6],
  ["enroladinho-presunto-queijo", 7],
  ["bolinho-azeitona", 8],
];
for (const [chave, indice] of vinculosFixture) {
  salvarVinculo({
    chave,
    produtoId: id(indice),
    nomeProduto: String(PRODUTOS[indice]?.nome ?? ""),
    origem: "sugestao-confirmada",
  });
}
salvarConfiguracaoProduto({
  produtoId: id(8),
  monteCombo: true,
  vendaSabor50: true,
  vendaCongelada: true,
  disponivelPdv: true,
  disponivelCardapio: true,
  precoMonte50: null,
  precoSabor50: null,
  precoCongelado: 1.1,
});
salvarComboLocal(criarComboTeste(0, "combo-teste-fritos"));
salvarComboLocal(criarComboTeste(1, "combo-teste-variados"));

(window as unknown as { __E02_2_FIXTURE__?: unknown }).__E02_2_FIXTURE__ = {
  produtos: PRODUTOS,
  categorias: CATEGORIAS,
  vinculos: vinculosFixture.map(([chave, indice]) => ({ chave, produtoId: id(indice) })),
};

function BancoDeEnsaio() {
  return (
    <div className="pdv-app-frame flex min-h-screen flex-col">
      <main className="flex-1">
        <PDV
          preview={false}
          produtosInjetados={PRODUTOS}
          categoriasInjetadas={CATEGORIAS}
          saldosInjetados={Object.fromEntries(
            vinculosFixture.map(([chave, indice]) => [
              chave,
              Number(PRODUTOS[indice]?.estoque ?? 0),
            ]),
          )}
        />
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
