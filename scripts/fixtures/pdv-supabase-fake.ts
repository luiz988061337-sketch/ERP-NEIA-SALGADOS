/**
 * Cliente Supabase em memória para o banco de ensaio do PDV.
 *
 * Nenhuma rede é acessada. As chamadas à RPC atômica são registradas em
 * `window.__PDV_RPC_CHAMADAS__` para conferência do payload efetivamente
 * enviado pelo adaptador `registrarVendaPdvAtomica`.
 */

type Estado = {
  tabela: string;
  operacao: "select" | "insert" | "delete";
  filtros: Array<[string, unknown]>;
  valores?: unknown;
};

const globos = globalThis as typeof globalThis & {
  __PDV_RPC_CHAMADAS__?: Array<{ nome: string; args: unknown }>;
  __PDV_CAIXA_ABERTA__?: boolean;
  __PDV_PEDIDO_ID__?: string;
  __PDV_ACEITE_FALHA__?: boolean;
  __E02_2_FIXTURE__?: { vinculos: { chave: string; produtoId: string }[] };
};

function copiar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

function resolver(estado: Estado): { data: unknown; error: null } {
  if (estado.tabela === "sabores_estoque" && estado.operacao === "select") {
    return {
      data: (globos.__E02_2_FIXTURE__?.vinculos ?? []).map(({ chave, produtoId }) => ({
        chave,
        produto_id: produtoId,
      })),
      error: null,
    };
  }
  if (estado.tabela === "caixa_sessoes" && estado.operacao === "select") {
    if (globos.__PDV_CAIXA_ABERTA__ === false) return { data: null, error: null };
    return {
      data: {
        id: "sessao-caixa-teste",
        aberta_em: new Date("2026-11-28T12:00:00Z").toISOString(),
        saldo_inicial: 100,
      },
      error: null,
    };
  }
  if (estado.operacao === "insert") return { data: copiar(estado.valores ?? null), error: null };
  return { data: [], error: null };
}

function construtor(tabela: string) {
  const estado: Estado = { tabela, operacao: "select", filtros: [] };
  const api: Record<string, (...args: unknown[]) => unknown> = {
    select() {
      estado.operacao = "select";
      return api;
    },
    insert(valores: unknown) {
      estado.operacao = "insert";
      estado.valores = valores;
      return api;
    },
    delete() {
      estado.operacao = "delete";
      return api;
    },
    eq(coluna: string, valor: unknown) {
      estado.filtros.push([coluna, valor]);
      return api;
    },
    gte(coluna: string, valor: unknown) {
      estado.filtros.push([coluna, valor]);
      return api;
    },
    neq(coluna: string, valor: unknown) {
      estado.filtros.push([coluna, valor]);
      return api;
    },
    in() {
      return api;
    },
    not() {
      return api;
    },
    abortSignal() {
      return api;
    },
    order() {
      return api;
    },
    limit() {
      return api;
    },
    maybeSingle() {
      return Promise.resolve(resolver(estado));
    },
    single() {
      return Promise.resolve(resolver(estado));
    },
    then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
      return Promise.resolve(resolver(estado)).then(resolve, reject);
    },
  };
  return api;
}

export const supabase = {
  from: (tabela: string) => construtor(tabela),
  async rpc(nome: string, args: unknown) {
    globos.__PDV_RPC_CHAMADAS__ ??= [];
    globos.__PDV_RPC_CHAMADAS__.push({ nome, args: copiar(args) });
    if (nome === "aceitar_pedido_atendente") {
      if (globos.__PDV_ACEITE_FALHA__) {
        return { data: [{ resultado: "erro-rede", detalhe: "falha de comunicação" }], error: null };
      }
      return { data: [{ resultado: "ok", detalhe: "aceite registrado" }], error: null };
    }
    return {
      data: {
        status: "criado",
        pedido_id: globos.__PDV_PEDIDO_ID__ ?? "pedido-pdv-teste",
        numero: 4242,
        total_centavos: Number((args as { p_dados?: { total?: number } })?.p_dados?.total ?? 0) * 100,
        pagamentos: [],
        pedido: { status: "recebido", pagamento_status: "pendente" },
      },
      error: null,
    };
  },
  auth: {
    async getSession() {
      return { data: { session: null }, error: null };
    },
    async getUser() {
      return { data: { user: { id: "funcionario-pdv-teste" } }, error: null };
    },
    onAuthStateChange() {
      return { data: { subscription: { unsubscribe() {} } } };
    },
    async signOut() {},
  },
};
