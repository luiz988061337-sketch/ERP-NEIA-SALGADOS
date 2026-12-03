/**
 * Vínculos operacionais manuais produto comercial ↔ sabor canônico (E02.2).
 *
 * A identidade é SEMPRE `sabor_chave` (chave canônica do catálogo de 26
 * sabores), nunca o nome do produto. Nenhum vínculo é criado automaticamente:
 * as sugestões nominalmente conferidas ficam disponíveis para CONFIRMAÇÃO
 * explícita do operador e só entram no estado depois disso.
 *
 * Persistência: somente `localStorage` do navegador. Isto é estado local de
 * conferência — não é escrita remota, não altera banco, RLS ou migration.
 * A ativação operacional definitiva continua dependente da migration 0129.
 */
import { normalizarNomeSabor } from "./catalogo-sabores-estoque";
import type { ComboCadastro } from "./combo-cadastro";
import type { ComponenteCombo } from "./combo-componentes";
import {
  COMBOS_COM_REFRIGERANTES_RASCUNHOS,
  COMBOS_PRONTOS_PREPARADOS,
} from "./catalogo-comercial-preparado";
import { comboAguardaLiberacao } from "./combo-cadastro";
import { avisarCanaisLocais } from "./configuracao-comercial";

const CHAVE_VINCULOS = "neia.e02.2.vinculos.v1";
const CHAVE_COMBOS = "neia.e02.2.combos.v1";

export type VinculoManual = {
  chave: string;
  produtoId: string;
  nomeProduto: string;
  confirmadoEm: string;
  origem: "manual" | "sugestao-confirmada";
};
type IdentidadeVinculo = Pick<VinculoManual, "chave" | "produtoId">;

export type SituacaoVinculo = "persistido" | "local" | "pendente";

/**
 * E02.7.3 — fonte única de classificação de vínculo comercial × sabor canônico.
 * "Persistido" exige confirmação com vínculo efetivo (produto válido) no banco;
 * "local" exige confirmação manual no browser; sem nenhuma das duas, o vínculo
 * permanece "pendente". A existência do sabor canônico não comprova vínculo.
 */
export function situacaoVinculo(params: {
  produtoIdPersistido?: string | null;
  produtoIdLocal?: string | null;
}): SituacaoVinculo {
  const produtoIdPersistido =
    typeof params.produtoIdPersistido === "string" ? params.produtoIdPersistido.trim() : "";
  const produtoIdLocal =
    typeof params.produtoIdLocal === "string" ? params.produtoIdLocal.trim() : "";
  if (produtoIdPersistido) return "persistido";
  if (produtoIdLocal) return "local";
  return "pendente";
}

/**
 * Sugestões conferidas manualmente em 30/11/2026. Não são aplicadas sozinhas:
 * aparecem na interface para confirmação do operador.
 */
export const SUGESTOES_CONFIRMADAS = [
  { nome: "bolinho de calabresa", chave: "bolinho-calabresa", rotulo: "Bolinho de calabresa" },
  {
    nome: "bolinho de milho com queijo",
    chave: "bolinho-milho-queijo",
    rotulo: "Bolinho milho/queijo",
  },
  { nome: "bolinho de queijo", chave: "bolinha-queijo", rotulo: "Bolinha de queijo" },
  { nome: "coxinha", chave: "coxinha-frango", rotulo: "Coxinha de frango" },
  { nome: "risolis", chave: "risoles-presunto-queijo", rotulo: "Risoles presunto/queijo" },
] as const;

function armazenamento(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function ler<T>(chave: string): T[] {
  const storage = armazenamento();
  if (!storage) return [];
  try {
    const bruto = storage.getItem(chave);
    const dados = bruto ? (JSON.parse(bruto) as unknown) : [];
    return Array.isArray(dados) ? (dados as T[]) : [];
  } catch {
    return [];
  }
}

function gravar<T>(chave: string, dados: T[]) {
  const storage = armazenamento();
  if (!storage) return;
  try {
    storage.setItem(chave, JSON.stringify(dados));
    avisarCanaisLocais();
  } catch {
    /* armazenamento indisponível: o estado em memória da tela permanece */
  }
}

export function carregarVinculos(): VinculoManual[] {
  return ler<VinculoManual>(CHAVE_VINCULOS).filter(
    (vinculo) =>
      typeof vinculo?.chave === "string" &&
      typeof vinculo?.produtoId === "string" &&
      vinculo.produtoId.length > 0,
  );
}

export function salvarVinculo(
  vinculo: Omit<VinculoManual, "confirmadoEm"> & { confirmadoEm?: string },
) {
  const registro: VinculoManual = {
    ...vinculo,
    confirmadoEm: vinculo.confirmadoEm ?? new Date().toISOString(),
  };
  const atual = carregarVinculos().filter(
    (item) => item.chave !== registro.chave && item.produtoId !== registro.produtoId,
  );
  gravar(CHAVE_VINCULOS, [...atual, registro]);
  return registro;
}

export function removerVinculo(chave: string) {
  gravar(
    CHAVE_VINCULOS,
    carregarVinculos().filter((item) => item.chave !== chave),
  );
}

/** Sugestão nominal aceita, desde que o nome normalizado seja exatamente igual. */
export function sugestaoParaProduto(nome: string) {
  const alvo = normalizarNomeSabor(nome);
  return (
    SUGESTOES_CONFIRMADAS.find((sugestao) => normalizarNomeSabor(sugestao.nome) === alvo) ?? null
  );
}

export function mapaProdutoParaChave(vinculos: readonly IdentidadeVinculo[] = carregarVinculos()) {
  return new Map(vinculos.map((vinculo) => [vinculo.produtoId, vinculo.chave] as const));
}

export function mapaChaveParaProduto(vinculos: readonly IdentidadeVinculo[] = carregarVinculos()) {
  return new Map(vinculos.map((vinculo) => [vinculo.chave, vinculo.produtoId] as const));
}

export function carregarCombosLocais(): ComboCadastro[] {
  const gravados = ler<ComboCadastro>(CHAVE_COMBOS).filter(
    (combo) => typeof combo?.id === "string" && typeof combo?.nome === "string",
  );
  const porId = new Map(gravados.map((combo) => [combo.id, combo]));
  const catalogo = [...COMBOS_PRONTOS_PREPARADOS, ...COMBOS_COM_REFRIGERANTES_RASCUNHOS];
  const preparados = catalogo.map((combo) => porId.get(combo.id) ?? combo);
  const idsPreparados = new Set(catalogo.map((combo) => combo.id));
  return [...preparados, ...gravados.filter((combo) => !idsPreparados.has(combo.id))].map(
    (combo) => (comboAguardaLiberacao(combo) ? { ...combo, disponivel: false } : combo),
  );
}

export function salvarComboLocal(combo: ComboCadastro): ComboCadastro[] {
  if (comboAguardaLiberacao(combo)) combo = { ...combo, disponivel: false };
  const atual = carregarCombosLocais();
  const indice = atual.findIndex((item) => item.id === combo.id);
  const proximo = [...atual];
  if (indice < 0) proximo.push(combo);
  else proximo[indice] = combo;
  gravar(CHAVE_COMBOS, proximo);
  return proximo;
}

/** Confirmação manual de disponibilidade de um rascunho para o PDV. */
export function confirmarComboLocal(id: string, disponivel: boolean): ComboCadastro[] {
  const proximo = carregarCombosLocais().map((combo) =>
    combo.id === id ? { ...combo, disponivel: disponivel && !comboAguardaLiberacao(combo) } : combo,
  );
  gravar(CHAVE_COMBOS, proximo);
  return proximo;
}

/** Componentes físicos de um combo cadastrado, já converts para produtoId. */
export function componentesDoCombo(
  combo: ComboCadastro,
  vinculos: readonly IdentidadeVinculo[] = carregarVinculos(),
): ComponenteCombo[] {
  if (comboAguardaLiberacao(combo)) return [];
  const porChave = mapaChaveParaProduto(vinculos);
  const componentes: ComponenteCombo[] = [];
  for (const [chave, quantidade] of Object.entries(combo.quantidades)) {
    const produtoId = porChave.get(chave);
    if (!produtoId || !Number.isSafeInteger(quantidade) || quantidade <= 0) continue;
    componentes.push({ produtoId, quantidade });
  }
  return componentes;
}
