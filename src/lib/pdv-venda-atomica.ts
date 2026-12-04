/**
 * Contrato financeiro canônico do PDV (0142 + 0143 + 0144) — PREPARADO,
 * DESATIVADO POR PADRÃO.
 *
 * Uma venda é criada pendente e quitada no próprio finalizar pelo RPC
 * `registrar_venda_pdv_atomica`. O módulo NUNCA escreve em tabela alguma e
 * NUNCA cria um segundo ledger: criação, reservas, auditoria e recebimentos
 * vivem na mesma transação do banco.
 *
 * Em resposta inconclusiva/falha de conexão, a mesma chave é consultada por
 * `verificar_recebimento_por_chave`. Não existe retry automático, não há
 * nova cobrança e não há fallback para o caminho legado que criava o pedido
 * pago.
 */

import { BUILD_PDV_CONTRATO_0144 } from "@/lib/corte";
import type { ModoRecebimentoPdv } from "@/lib/pdv-recebimento";
import {
  ehUuidCriacao,
  mapearItensCriacao,
  type ItemCriacao,
} from "@/lib/criacao-atomica";

export type ItemVendaPdv = ItemCriacao;

/** Attestation separada e desligada para montagens; não habilita 0144 sozinha. */
export type DependenciasPdvComponentes = {
  catalogo_canonico: boolean;
  criacao_com_componentes: boolean;
  preco_canonico: boolean;
  reserva_e_cobertura_por_sabor: boolean;
};

export const DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS: DependenciasPdvComponentes = {
  catalogo_canonico: false,
  criacao_com_componentes: false,
  preco_canonico: false,
  reserva_e_cobertura_por_sabor: false,
};

function componentesHabilitados(deps: DependenciasPdvComponentes) {
  return Object.values(deps).every(Boolean);
}

export type LinhaPagamentoPdv = {
  meio: "dinheiro" | "pix" | "credito" | "debito" | string;
  valorCentavos: number;
  valorEntregueCentavos?: number | null;
  confirmado?: boolean;
};

export type EntradaVendaPdvAtomica = {
  pedidoId: string;
  dados: Record<string, unknown>;
  itens: ItemVendaPdv[];
  /** Somente linhas efetivamente recebidas. Pode ser vazio em `retirada`. */
  pagamentos: LinhaPagamentoPdv[];
  caixaSessaoId?: string | null;
  /** `agora` (padrão) exige quitação; `retirada` permite saldo pendente. */
  modoRecebimento?: ModoRecebimentoPdv;
};

export type RespostaRpc = { data: unknown; error: unknown };

export type ClienteRpcPdv = {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RespostaRpc>;
};

export type DependenciasPdv0144 = {
  migration_0142: boolean;
  migration_0143: boolean;
  migration_0144: boolean;
  fallback_legado_removido: boolean;
};

export const DEPENDENCIAS_PDV_0144_PADRAO: DependenciasPdv0144 = {
  migration_0142: false,
  migration_0143: false,
  migration_0144: false,
  fallback_legado_removido: false,
};

/**
 * Attestation do BUNDLE DE CORTE 0144.
 *
 * Só é usada quando `VITE_FF_PDV_CONTRATO_0144=on`. As evidências exigidas
 * para declarar cada dependência estão registradas em
 * `docs/projeto-diretor/central-atendente-retomada/validacao-final-fase1-local.md`
 * (0142/0143/0144 presentes no banco restaurado, RPCs, grants, ledger e
 * integridade conferidos) e no relatório de publicação de homologação.
 *
 * `fallback_legado_removido` é verdadeira porque o mesmo interruptor de build
 * que consome esta attestation remove o bloco legado do bundle por
 * constant-folding; não é uma promessa de runtime.
 */
export const DEPENDENCIAS_PDV_0144_CORTE: DependenciasPdv0144 = {
  migration_0142: true,
  migration_0143: true,
  migration_0144: true,
  fallback_legado_removido: true,
};

/**
 * Attestation efetiva: no bundle de corte usa a de corte; em qualquer outro
 * build usa a padrão (tudo `false` => gate "preparado"/"desativado" => nada
 * executa). O chamador deve passá-la explicitamente para a RPC atômica.
 */
export const ATTESTACAO_PDV_0144: DependenciasPdv0144 = BUILD_PDV_CONTRATO_0144
  ? DEPENDENCIAS_PDV_0144_CORTE
  : DEPENDENCIAS_PDV_0144_PADRAO;

export type EstadoGatePdv = "desativado" | "preparado" | "habilitado";

export type ResultadoGatePdv =
  | { ok: true; estado: "habilitado"; faltando: Array<keyof DependenciasPdv0144> }
  | {
      ok: false;
      estado: "desativado" | "preparado";
      faltando: Array<keyof DependenciasPdv0144>;
    };

const REQUISITOS: readonly (keyof DependenciasPdv0144)[] = [
  "migration_0142",
  "migration_0143",
  "migration_0144",
  "fallback_legado_removido",
];

export function avaliarGatePdv0144(
  flagAtiva: boolean,
  deps: DependenciasPdv0144 = DEPENDENCIAS_PDV_0144_PADRAO,
): ResultadoGatePdv {
  if (!flagAtiva) return { ok: false, estado: "desativado", faltando: [] };
  const faltando = REQUISITOS.filter((chave) => !deps[chave]);
  if (faltando.length) return { ok: false, estado: "preparado", faltando };
  return { ok: true, estado: "habilitado", faltando: [] };
}

export type ResultadoVendaPdv =
  | {
      ok: true;
      estado: "registrado";
      pedidoId: string;
      numero: string;
      totalCentavos: number;
      pagamentos: unknown[];
      chaves: string[];
    }
  | {
      ok: false;
      estado: "desativado" | "preparado" | "entrada_invalida" | "negocio" | "erro_tecnico";
      motivo?: string | undefined;
      status?: string | undefined;
      detalhe?: string | undefined;
      faltando?: Array<keyof DependenciasPdv0144> | undefined;
      chaves?: string[] | undefined;
    };

function ehUuid(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor);
}

/** Padrão `agora` preserva o contrato anterior; retirada aceita zero linhas. */
function entradasModo(entrada: EntradaVendaPdvAtomica): ModoRecebimentoPdv {
  return entrada.modoRecebimento === "retirada" ? "retirada" : "agora";
}

function mapearPagamentos(pagamentos: LinhaPagamentoPdv[]): Array<Record<string, unknown>> {
  return pagamentos.map((p) => {
    const linha: Record<string, unknown> = {
      meio: p.meio,
      valor_centavos: p.valorCentavos,
    };
    if (p.meio === "dinheiro") {
      linha["valor_entregue_centavos"] = p.valorEntregueCentavos ?? p.valorCentavos;
    } else {
      linha["confirmado"] = p.confirmado === true;
    }
    return linha;
  });
}

function chavesDaVenda(pedidoId: string, quantidade: number): string[] {
  return Array.from({ length: quantidade }, (_, indice) => `pdv:${pedidoId}:${indice + 1}`);
}

function erroTecnico(error: unknown, chaves: string[]): ResultadoVendaPdv {
  const texto = String(
    (error as { message?: string; hint?: string; details?: string })?.message ??
      (error as { message?: string })?.message ??
      error ??
      "",
  );
  const motivo = /PGRST202|could not find the function/i.test(texto)
    ? "rpc_indisponivel"
    : /permission|nao_autorizado|JWT/i.test(texto)
      ? "rpc_sem_permissao"
      : /fetch|network|Failed to fetch|timeout/i.test(texto)
        ? "erro_rede"
        : "erro_tecnico";
  return { ok: false, estado: "erro_tecnico", motivo, detalhe: texto, chaves };
}

export async function registrarVendaPdvAtomica(
  cliente: ClienteRpcPdv,
  entrada: EntradaVendaPdvAtomica,
  opcoes: {
    flagAtiva?: boolean;
    dependencias?: DependenciasPdv0144;
    dependenciasComponentes?: DependenciasPdvComponentes;
  } = {},
): Promise<ResultadoVendaPdv> {
  const gate = avaliarGatePdv0144(
    opcoes.flagAtiva ?? BUILD_PDV_CONTRATO_0144,
    opcoes.dependencias ?? DEPENDENCIAS_PDV_0144_PADRAO,
  );
  if (!gate.ok) {
    return { ok: false, estado: gate.estado, faltando: gate.faltando };
  }
  const modo = entradasModo(entrada);
  if (
    !ehUuid(entrada.pedidoId) ||
    !Array.isArray(entrada.itens) ||
    entrada.itens.length === 0 ||
    !Array.isArray(entrada.pagamentos) ||
    (modo === "agora" && entrada.pagamentos.length === 0)
  ) {
    return { ok: false, estado: "entrada_invalida" };
  }
  for (const item of entrada.itens) {
    if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
      return { ok: false, estado: "entrada_invalida" };
    }
    const componentes = item.componentes ?? [];
    if (item.kitChave !== undefined) {
      if (item.produtoId || componentes.length || !/^[a-zA-Z0-9:_-]{3,120}$/.test(item.kitChave)) {
        return { ok: false, estado: "entrada_invalida" };
      }
      continue;
    }
    if (componentes.length) {
      if (!componentesHabilitados(opcoes.dependenciasComponentes ?? DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS)) {
        return { ok: false, estado: "preparado", motivo: "componentes_nao_habilitados" };
      }
      if (item.produtoId || componentes.some((componente) => !ehUuidCriacao(componente.produtoId) || !Number.isInteger(componente.quantidade) || componente.quantidade <= 0)) {
        return { ok: false, estado: "entrada_invalida" };
      }
    } else if (!item.produtoId || !ehUuid(item.produtoId)) {
      return { ok: false, estado: "entrada_invalida" };
    }
  }
  for (const p of entrada.pagamentos) {
    if (!Number.isInteger(p.valorCentavos) || p.valorCentavos <= 0) {
      return { ok: false, estado: "entrada_invalida" };
    }
    if (p.meio === "dinheiro") {
      const entregue = p.valorEntregueCentavos ?? p.valorCentavos;
      if (!Number.isInteger(entregue) || entregue < p.valorCentavos) {
        return { ok: false, estado: "entrada_invalida" };
      }
    } else if (p.confirmado !== true) {
      return { ok: false, estado: "entrada_invalida", motivo: "confirmacao_efetiva_requerida" };
    }
  }

  const chaves = chavesDaVenda(entrada.pedidoId, entrada.pagamentos.length);
  const { data, error } = await cliente.rpc("registrar_venda_pdv_atomica", {
    p_id: entrada.pedidoId,
    p_dados: {
      ...entrada.dados,
      pagamento_imediato: false,
      modo_recebimento: modo,
    },
    p_itens: mapearItensCriacao(entrada.itens),
    p_pagamentos: mapearPagamentos(entrada.pagamentos),
    p_caixa_sessao_id: entrada.caixaSessaoId ?? null,
  });
  if (error) return erroTecnico(error, chaves);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, estado: "erro_tecnico", motivo: "resposta_invalida", chaves };
  }

  const resposta = data as Record<string, unknown>;
  const status = typeof resposta["status"] === "string" ? resposta["status"] : "";
  const detalhe = typeof resposta["detalhe"] === "string" ? resposta["detalhe"] : undefined;
  if (!["criado", "ja_criado"].includes(status)) {
    return {
      ok: false,
      estado: "negocio",
      status,
      detalhe,
      chaves,
    };
  }
  if (typeof resposta["pedido_id"] !== "string" || !Array.isArray(resposta["pagamentos"])) {
    return { ok: false, estado: "erro_tecnico", motivo: "resposta_invalida", chaves };
  }

  return {
    ok: true,
    estado: "registrado",
    pedidoId: resposta["pedido_id"],
    numero: String(resposta["numero"] ?? ""),
    totalCentavos: Number(resposta["total_centavos"] ?? 0),
    pagamentos: resposta["pagamentos"],
    chaves,
  };
}

export type SituacaoChavePdv =
  | { chave: string; registrado: true; eventoId: string; valorCentavos: number }
  | { chave: string; registrado: false; status: string };

/** Após falha de conexão: consulta as chaves, nunca cria nova cobrança. */
export async function verificarRecuperacaoPdv(
  cliente: ClienteRpcPdv,
  chaves: string[],
): Promise<SituacaoChavePdv[]> {
  const resultados: SituacaoChavePdv[] = [];
  for (const chave of chaves) {
    const { data, error } = await cliente.rpc("verificar_recebimento_por_chave", {
      p_chave_idempotencia: chave,
    });
    if (error || !data || typeof data !== "object") {
      resultados.push({ chave, registrado: false, status: "consulta_indisponivel" });
      continue;
    }
    const resposta = data as Record<string, unknown>;
    if (resposta["status"] === "registrado" && typeof resposta["evento_id"] === "string") {
      resultados.push({
        chave,
        registrado: true,
        eventoId: resposta["evento_id"],
        valorCentavos: Number(resposta["valor_centavos"] ?? 0),
      });
    } else {
      resultados.push({
        chave,
        registrado: false,
        status: String(resposta["status"] ?? "desconhecido"),
      });
    }
  }
  return resultados;
}
