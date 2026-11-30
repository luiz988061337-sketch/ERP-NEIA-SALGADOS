/**
 * Banco de ensaio LOCAL da vinculação manual (E02.2).
 *
 * Renderiza o componente real `EstoqueVisualV01` na visão Vínculos com dados
 * fictícios em memória. Não acessa banco, não infere vínculo por nome e não
 * faz parte do build publicado.
 */
import { createRoot } from "react-dom/client";
import {
  EstoqueVisualV01,
  type VisaoEstoque,
} from "@/components/admin/estoque/salgados-visual-v01";
import { salvarVinculo } from "@/lib/vinculos-operacionais";
import "../styles.css";
import "../erp-dark.css";
import "../l1-a-legibilidade.css";

document.documentElement.classList.add("erp-admin");
document.body.classList.add("erp-admin");

const PRODUTOS: Array<{ id: string; nome: string }> = [
  { id: "prod-coxinha", nome: "Coxinha de Frango" },
  { id: "prod-bolinha", nome: "Bolinha de Queijo" },
  { id: "prod-risoles", nome: "Risoles de Presunto e Queijo" },
  { id: "prod-bolinho-calabresa", nome: "Bolinho de Calabresa" },
  { id: "prod-bolinho-milho", nome: "Bolinho de Milho com Queijo" },
];

const SABORES = [
  { chave: "coxinha-frango", nome: "Coxinha de frango" },
  { chave: "bolinha-queijo", nome: "Bolinha de queijo" },
  { chave: "risoles-presunto-queijo", nome: "Risoles presunto/queijo" },
  { chave: "bolinho-calabresa", nome: "Bolinho de calabresa" },
  { chave: "bolinho-milho-queijo", nome: "Bolinho milho/queijo" },
  { chave: "kibe", nome: "Kibe" },
  { chave: "croquete", nome: "Croquete" },
  { chave: "esfirra-carne", nome: "Esfirra de carne" },
] as const;

localStorage.removeItem("neia.e02.2.vinculos.v1");
const VINCULOS = [
  salvarVinculo({
    chave: "coxinha-frango",
    produtoId: "prod-coxinha",
    nomeProduto: "Coxinha de Frango",
    origem: "sugestao-confirmada",
  }),
  salvarVinculo({
    chave: "bolinha-queijo",
    produtoId: "prod-bolinha",
    nomeProduto: "Bolinha de Queijo",
    origem: "sugestao-confirmada",
  }),
];

const PRODUTO_POR_ID = new Map(PRODUTOS.map((produto) => [produto.id, produto]));
const VINCULO_POR_CHAVE = new Map(VINCULOS.map((vinculo) => [vinculo.chave, vinculo]));

const linhas = SABORES.map((sabor) => {
  const vinculo = VINCULO_POR_CHAVE.get(sabor.chave);
  const produto = vinculo ? PRODUTO_POR_ID.get(vinculo.produtoId) : undefined;
  return {
    chave: sabor.chave,
    nome: sabor.nome,
    produto: produto
      ? {
          id: produto.id,
          nome: produto.nome,
          minimo: 50,
          fisico: 400,
          reservado: 0,
          disponivel: 400,
          lotesTodos: [],
          reservas: [],
        }
      : null,
  };
});

createRoot(document.getElementById("root")!).render(
  <div className="neia-a01 mx-auto max-w-[1200px] p-4">
    <h1 className="mb-3 text-xl font-bold text-[#F2CE6B]">
      Vínculo manual — chave canônica (E02.2)
    </h1>
    <EstoqueVisualV01
      visao={"Vínculos" as Exclude<VisaoEstoque, "Visão geral">}
      linhas={linhas}
      hoje="2026-11-30"
      confirmado={(sabor) => !!VINCULO_POR_CHAVE.get(sabor.chave)}
      vinculos={VINCULOS}
      produtosParaVinculo={PRODUTOS.map((produto) => ({ ...produto }))}
      onConfirmarVinculo={(vinculo) => {
        salvarVinculo(vinculo);
      }}
      podeMovimentar
      abrirCadastroVinculos={() => {}}
      abrirPerda={() => {}}
      abrirInventario={() => {}}
      abrirMovimentos={() => {}}
      abrirProduto={() => {}}
      pedidoLabel={(id) => `#${id}`}
      historicoProdutos={[]}
      formatoData={(data) => (data ? data.slice(0, 10).split("-").reverse().join("/") : "—")}
    />
  </div>,
);
