import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
import { etapas, montarEtapa, sqlDaEtapa, projeto, host, endpoint } from "./publicar.mjs";

function carregar(modulo, nomes, dependencias = {}) {
  const fonte = readFileSync(new URL("../../src/lib/" + modulo, import.meta.url), "utf8")
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];\s*$/gm, "")
    .replace(/^export /gm, "");
  const contexto = vm.createContext({ ...dependencias, resultado: undefined });
  vm.runInContext(stripTypeScriptTypes(fonte) + "\nresultado = {" + nomes.join(",") + "};", contexto);
  return contexto.resultado;
}

const { lerPaginas } = carregar("paginar-consulta.ts", ["lerPaginas"]);
const linhas = Array.from({ length: 1051 }, (_, i) => i);
// Simula PostgREST com um máximo menor do que o tamanho pedido pelo cliente.
const paginas = await lerPaginas(async (inicio, fim) => ({
  data: linhas.slice(inicio, Math.min(inicio + 81, fim + 1)), error: null,
}));
assert.deepEqual(Array.from(paginas), linhas);
await assert.rejects(() => lerPaginas(async () => ({ data: null, error: null })));

const idTeste = "4ade1891-9062-43f1-8833-65386ffb8b7b";
const idReal = "0c54230e-93a4-49d2-ae16-d820293ce035";
const pedidos = [{ id: idTeste, total: 9000 }, { id: idReal, total: 4250 }];
let resposta = { data: null, error: null };
let estado = { isSuccess: false, isError: false, data: undefined };
let ultimoEstadoQuery;
const { usePedidosTeste, useConsultaIndicadores, semRegistrosTeste } = carregar(
  "registros-teste.ts", ["usePedidosTeste","useConsultaIndicadores","semRegistrosTeste"], {
    useMemo: (fn) => fn(),
    useSession: () => ({ user: { id: idReal } }),
    useQuery: (opcoes) => {
      if (opcoes.queryKey[0] === "pedidos-teste-ids") return { ...estado, refetch: async () => opcoes.queryFn({ signal: new AbortController().signal }) };
      ultimoEstadoQuery = opcoes;
      return { isSuccess: true, data: pedidos, refetch: async () => undefined };
    },
    supabase: { rpc: () => ({ abortSignal: async () => resposta }) },
  },
);
const indicadores = () => useConsultaIndicadores({
  queryKey: ["teste"], queryFn: async (_, ids) => semRegistrosTeste(pedidos, (p) => p.id, ids),
});
assert.equal(indicadores().data, undefined);
assert.equal(indicadores().isPending, true);
assert.equal(ultimoEstadoQuery.enabled, false);
resposta = { data: null, error: { message: "conexão perdida" } };
estado = { isSuccess: false, isError: true, data: [idTeste] };
assert.equal(indicadores().data, undefined);
assert.equal(indicadores().isError, true);
await assert.rejects(usePedidosTeste().refetch, /conexão perdida/);
resposta = { data: [idTeste], error: null };
estado = { isSuccess: true, isError: false, data: await usePedidosTeste().refetch() };
indicadores();
const primeiraChave = JSON.stringify(ultimoEstadoQuery.queryKey);
assert.deepEqual(Array.from(await ultimoEstadoQuery.queryFn({})), [pedidos[1]]);
estado = { isSuccess: true, isError: false, data: [idReal] };
indicadores();
assert.notEqual(JSON.stringify(ultimoEstadoQuery.queryKey), primeiraChave);
assert.deepEqual(Array.from(await ultimoEstadoQuery.queryFn({})), [pedidos[0]]);

for (const etapa of etapas) {
  const sql = montarEtapa(etapa, {
    janela: idReal, responsavel: idTeste, commit: "a".repeat(40),
  }, { estadoMd5: "b".repeat(32), estadoAfetadoMd5: "c".repeat(32) });
  assert.match(sql, /pg_try_advisory_xact_lock/);
  assert.match(sql, /conjunto_de_uuid_divergente/);
  assert.match(sql, /contrato_0145_divergente/);
  assert.match(sql, /COMMIT;/);
  assert.doesNotMatch(sql, /neia_e02104_ensaio|ORDER BY id LIMIT 1;/);
  assert.equal(sqlDaEtapa(etapa).ddl, /^\d/.test(etapa));
}
assert.throws(() => sqlDaEtapa("0145"));
assert.equal(host, "api.supabase.com");
assert.equal(endpoint, `https://api.supabase.com/v1/projects/${projeto}/database/query`);
console.log("E02107_PAGINACAO_FILTRO_ROTEIROS_OK");
