import assert from "node:assert/strict";
import postgres from "postgres";
import { endpoint, enviarPelaGestao, etapas, montarJanela, sqlProvaDoBackup } from "./publicar.mjs";

const { PGHOST, PGPORT, PGDATABASE, PGPASSWORD } = process.env;
assert.equal(PGHOST, "127.0.0.1");
assert.equal(PGDATABASE, "neia_e02_final_base");
assert.match(PGPORT, /^\d+$/);
assert(PGPASSWORD, "Configure a senha da projeção local.");

const abrir = () => postgres({
  host: PGHOST, port: Number(PGPORT), database: PGDATABASE, user: "postgres",
  password: PGPASSWORD, max: 1, ssl: false, onnotice() {},
});
const sql = abrir();
const historico0145 = "811ecf6606108cbea0c7c42e5da36fff";
const estado = async () => {
  const [result] = await sql`
    SELECT to_regclass('neia_operacao.e02107_publicacao')::text AS diario,
           to_regclass('public.sabores_estoque_vinculos')::text AS vinculos,
           (SELECT count(*)::int FROM public.reservas_estoque WHERE status='ativa') AS reservas,
           (SELECT count(*)::int FROM public.pedido_pagamento_eventos) AS eventos,
           md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure)) AS financeiro,
           (SELECT count(*)::int FROM supabase_migrations.schema_migrations) AS migrations
  `;
  return result;
};

try {
  const [contexto] = await sql`
    SELECT current_database() AS banco, inet_server_addr()::text AS host,
           current_setting('server_version_num')::int AS versao,
           (SELECT id FROM auth.users WHERE public.has_role(id,'admin')) AS responsavel
  `;
  assert.equal(contexto.banco, PGDATABASE);
  assert.match(contexto.host, /^127\.0\.0\.1(?:\/32)?$/);
  assert.equal(Math.floor(contexto.versao / 10000), 17);
  const inicial = await estado();
  assert.equal(inicial.diario, null);
  assert.equal(inicial.vinculos, null);
  assert.equal(inicial.reservas, 11);
  assert.equal(inicial.eventos, 14);
  assert.equal(inicial.migrations, 18);
  assert.equal(inicial.financeiro, historico0145);

  const prova = (await sql.unsafe(sqlProvaDoBackup("a".repeat(64))).simple()).flat()
    .find((row) => row.jsonb_build_object).jsonb_build_object;
  const manifesto = {
    janela: "fd54390c-6547-4f96-81a1-b21aec14d859",
    commit: "b".repeat(40),
    responsavel: contexto.responsavel,
  };
  const janela = montarJanela(manifesto,prova)
    .replaceAll("current_database() <> 'postgres'", "current_database() <> 'neia_e02_final_base'")
    .replaceAll("current_database() <> ''postgres''", "current_database() <> ''neia_e02_final_base''");
  assert.doesNotMatch(janela, /^\\(?:if|set|echo|endif|else)|\\gset$/m);
  assert(Buffer.byteLength(janela) < 2_000_000, "Uma única requisição deve conter a janela.");

  await assert.rejects(() => sql.unsafe(janela.replace(prova.estadoAfetadoMd5,"0".repeat(32))).simple(),
    /snapshot_inicial_divergente/);
  await sql`ROLLBACK`;
  assert.deepEqual(await estado(), inicial);

  const concorrente = abrir();
  try {
    await concorrente.unsafe("BEGIN; LOCK TABLE public.pedidos IN ROW EXCLUSIVE MODE;").simple();
    await assert.rejects(() => sql.unsafe(janela).simple(), { code: "55P03" });
    await sql`ROLLBACK`;
  } finally {
    await concorrente.unsafe("ROLLBACK");
    await concorrente.end();
  }
  assert.deepEqual(await estado(), inicial);

  const corte = janela.lastIndexOf("\nCOMMIT;\nSELECT etapa");
  assert(corte > 0);
  const antesCommit = janela.slice(0,corte);
  await assert.rejects(() => sql.unsafe(antesCommit + "\nSELECT 1/0;" + janela.slice(corte)).simple(),
    { code: "22012" });
  await sql`ROLLBACK`;
  assert.deepEqual(await estado(), inicial);

  const desconectado = abrir();
  await desconectado.unsafe(antesCommit).simple();
  await desconectado.end({timeout:0});
  assert.deepEqual(await estado(), inicial);

  const enviarTeste = async (url, opcoes) => {
    assert.equal(url, endpoint);
    assert.equal(opcoes.redirect, "error");
    assert.deepEqual(JSON.parse(opcoes.body),{query:janela});
    await sql.unsafe(janela).simple();
    throw new Error("resposta interrompida depois do commit");
  };
  await assert.rejects(() => enviarPelaGestao(janela,"credencial-simulada",enviarTeste), /Confira o diário/);
  const [confirmado] = await sql`
    SELECT count(*)::int AS etapas, max(commit_sha) AS commit
    FROM neia_operacao.e02107_publicacao
  `;
  assert.deepEqual(confirmado,{etapas: etapas.length, commit: manifesto.commit});
  const final = await estado();
  assert.equal(final.reservas,0);
  assert.equal(final.financeiro,historico0145);
  assert.equal(final.migrations,inicial.migrations + 11);
  const [catalogo] = await sql`SELECT count(*)::int AS vinculos FROM public.sabores_estoque_vinculos`;
  assert.equal(catalogo.vinculos,26);
  await sql.unsafe(janela).simple();
  assert.deepEqual(await estado(),final);
  console.log("E02_GESTAO_SQL_PURO_ATOMICIDADE_INTERRUPCAO_REPLAY_OK");
} finally {
  await sql.end({timeout:1});
}
