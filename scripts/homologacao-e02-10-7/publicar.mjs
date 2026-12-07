import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const projeto = "lflzlcqinarrcgncafol";
export const host = "db." + projeto + ".supabase.co";
const base = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(base, "../..");
const dirSql = join(raiz, "drizzle/migrations");
const autorizados = JSON.parse(readFileSync(join(base,"pedidos-autorizados.json"),"utf8"));
const versoes = ["0129","0146","0147","0148","0149","0150","0151","0152","0153","0154","0155"];
const etapasDados = {
  marcar: "marcar-pedidos-teste-e02-10-4",
  reservas: "encerrar-dez-reservas-e02-10-4",
  regularizar: "regularizar-pedidos-teste-e02-10-4",
  encerrar: "encerrar-pedido-1023-e02-10-5",
  catalogo: "carga-catalogo-26-e02-10-4",
  integridade: "verificar-integridade-e02-10-5",
};
export const etapas = ["preflight", ...versoes, ...Object.keys(etapasDados)];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha256 = /^[a-f0-9]{64}$/;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const sqlText = (str) => "'" + str.replaceAll("'", "''") + "'";
const identificacaoFinanceira = "811ecf6606108cbea0c7c42e5da36fff";

function exigir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

function replaceUnico(sql, texto, valor) {
  const partes = sql.split(texto);
  exigir(partes.length === 2, "Âncora SQL ausente ou repetida.");
  return partes.join(valor);
}

function semTransacao(sql) {
  return sql.replace(/^(?:BEGIN|COMMIT);[ \t]*$/gm, "");
}

export function sqlDaEtapa(etapa) {
  if (etapa === "preflight") return { ddl: false, codigo: "" };
  if (versoes.includes(etapa)) {
    const arquivos = readdirSync(dirSql).filter((nome) => nome.startsWith(etapa + "_") && nome.endsWith(".sql"));
    exigir(arquivos.length === 1, "Migration ausente ou ambígua.");
    const nome = arquivos[0];
    const fonte = readFileSync(join(dirSql,nome),"utf8").replaceAll("\r\n","\n");
    exigir(/^BEGIN;$/m.test(fonte) && /^COMMIT;$/m.test(fonte), "Migration precisa declarar transação.");
    return { ddl: true, codigo: semTransacao(fonte), fonte, nome: nome.slice(0,-4) };
  }
  exigir(Object.hasOwn(etapasDados,etapa), "Etapa desconhecida.");
  const original = readFileSync(join(raiz,"scripts/homologacao-pg17",etapasDados[etapa]+".sql"),"utf8").replaceAll("\r\n","\n");
  // Os roteiros do clone conservam suas próprias barreiras e permanecem executáveis no clone.
  let codigo = replaceUnico(original,
    "current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL",
    "current_database() <> 'postgres' OR current_setting('neia.janela_projeto',true) IS DISTINCT FROM '" + projeto + "'");
  const selecaoAdmin = /SELECT user_id INTO v_admin\s+FROM public\.user_roles\s+WHERE role\s*=\s*'admin'\s+ORDER BY id\s+LIMIT 1;/g;
  exigir([...codigo.matchAll(selecaoAdmin)].length === (etapa === "integridade" ? 0 : 1), "Responsável automático ou âncora divergente.");
  codigo = codigo.replace(selecaoAdmin,
    "v_admin := current_setting('request.jwt.claim.sub',true)::uuid;\n  IF NOT public.has_role(v_admin,'admin') THEN RAISE EXCEPTION 'responsavel_nao_autorizado'; END IF;");
  codigo = codigo.replace(/^\\(?:set|echo).*$/gm,"")
    .replaceAll("neia_e02104_ensaio", "homologação validada");
  exigir(!/^\\/m.test(codigo), "Comando psql inesperado dentro da etapa.");
  return { ddl: false, codigo: semTransacao(codigo), fonte: original };
}

function validarManifesto(m, etapa) {
  exigir(m.projeto === projeto && m.host === host, "Destino de homologação divergente.");
  exigir(/^[a-f0-9]{40}$/.test(m.commit) && uuid.test(m.responsavel), "Informe commit completo e UUID do responsável.");
  exigir(typeof m.autorizacao === "string" && m.autorizacao.trim().length >= 8, "A autorização expressa deve ser identificada.");
  exigir(uuid.test(m.janela), "Identifique a janela com um UUID.");
  exigir(Array.isArray(m.etapas) && m.etapas.join() === etapas.join() && m.etapas.includes(etapa), "Manifesto de etapas divergente.");
  exigir(m.snapshot?.sessoes === 3 && m.snapshot?.ledger === 14 &&
    m.snapshot?.pedidos === 15 && m.snapshot?.reservasAtivas === 11 &&
    m.snapshot?.lotes === 0 && sha256.test(m.snapshot?.sha256), "A conferência do estado inicial está incompleta.");
  exigir(m.backup?.projeto === projeto && m.restauracao?.projeto === projeto &&
    m.restauracao?.resultado === "RESTAURACAO_INTEGRAL_VERIFICADA" &&
    sha256.test(m.backup.sha256) && m.restauracao.backupSha256 === m.backup.sha256 &&
    sha256.test(m.restauracao.sha256) &&
    Date.parse(m.restauracao.concluidaEm) >= Date.parse(m.backup.concluidoEm) &&
    Date.parse(m.backup.concluidoEm) >= Date.parse(m.inicio) &&
    Date.parse(m.restauracao.concluidaEm) <= Date.now(), "Backup atualizado e restauração de prova precisam pertencer à janela.");
  for (const [arquivo, esperado] of [
    [m.backup.manifestoArquivo, m.backup.sha256],
    [m.restauracao.relatorioArquivo, m.restauracao.sha256],
    [m.snapshot.arquivo, m.snapshot.sha256],
  ]) {
    exigir(typeof arquivo === "string" && isAbsolute(arquivo) &&
      sha(readFileSync(arquivo)) === esperado, "Evidência ausente ou com hash divergente.");
  }
  const prova = JSON.parse(readFileSync(m.snapshot.arquivo,"utf8"));
  exigir(prova.projeto === projeto && prova.pedidosSha256 === sha(JSON.stringify(autorizados)) &&
    prova.backupSha256 === m.backup.sha256 && /^[a-f0-9]{32}$/.test(prova.estadoMd5),
    "A prova inicial não corresponde aos UUIDs e ao backup desta janela.");
  return prova;
}

const sqlPedidos = autorizados.map(({numero,pedido_id,reserva_id}) =>
  "(" + numero + "," + sqlText(pedido_id) + "::uuid," +
  (reserva_id ? sqlText(reserva_id) + "::uuid" : "NULL::uuid") + ")",
).join(",\n");
const resumoInicial = "md5(jsonb_build_array(" + [
  "pedidos", "pedido_pagamento_eventos", "reservas_estoque", "caixa_sessoes",
  "produtos", "estoque_mov", "estoque_movimentacoes", "lotes",
].map((t) => "(SELECT md5(coalesce(string_agg(t::text,'|' ORDER BY t.id),'')) FROM public." + t + " t)").join(",") + ")::text)";

// Executar na cópia restaurada, com psql -X -qAt. Gera a prova JSON sem dados pessoais.
export function sqlProvaDoBackup(backupSha256) {
  exigir(sha256.test(backupSha256), "Hash do manifesto do backup inválido.");
  return "BEGIN READ ONLY; SET LOCAL TIME ZONE 'UTC'; SET LOCAL DateStyle = 'ISO, YMD'; SELECT jsonb_build_object(" +
    "'projeto','" + projeto + "','backupSha256','" + backupSha256 + "','pedidosSha256','" +
    sha(JSON.stringify(autorizados)) + "','estadoMd5'," + resumoInicial + "); ROLLBACK;";
}

function sessaoInicial(responsavel) {
  return `
DO $janela$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres' OR session_user <> 'postgres'
     OR inet_server_addr() IS NULL OR inet_server_port() <> 5432
     OR NOT EXISTS (SELECT FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl)
     OR NOT public.has_role('${responsavel}'::uuid,'admin') THEN
    RAISE EXCEPTION 'destino_tls_executor_ou_responsavel_divergente';
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtextextended('neia:e02.10.7:publicacao',0)) THEN
    RAISE EXCEPTION 'janela_concorrente';
  END IF;
  IF md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure))
    <> '${identificacaoFinanceira}' THEN RAISE EXCEPTION 'contrato_0145_divergente'; END IF;
END;
$janela$;
SELECT set_config('request.jwt.claim.sub','${responsavel}',true),
       set_config('neia.janela_projeto','${projeto}',true);
CREATE TEMP TABLE e02107_alvos (numero integer,pedido uuid,reserva uuid) ON COMMIT DROP;
INSERT INTO e02107_alvos VALUES ${sqlPedidos};
DO $janela$
BEGIN
  IF EXISTS (
    SELECT 1 FROM e02107_alvos a LEFT JOIN public.pedidos p ON p.id = a.pedido
    WHERE p.numero IS DISTINCT FROM a.numero
  ) OR (SELECT count(*) FROM public.pedidos) <> 15
    OR EXISTS (
      SELECT 1 FROM e02107_alvos a FULL JOIN public.reservas_estoque r ON r.id = a.reserva
      WHERE (a.reserva IS NOT NULL OR r.id IS NOT NULL) AND a.pedido IS DISTINCT FROM r.pedido_id
    ) THEN RAISE EXCEPTION 'conjunto_de_uuid_divergente'; END IF;
END;
$janela$;`;
}

export function montarEtapa(etapa, manifesto, prova) {
  const { ddl, codigo, fonte, nome } = sqlDaEtapa(etapa);
  const anterior = etapas[etapas.indexOf(etapa)-1];
  const janela = sqlText(manifesto.janela);
  const commit = sqlText(manifesto.commit);
  const responsavel = sqlText(manifesto.responsavel);
  const digest = sha(fonte ?? codigo);
  return `
\\set ON_ERROR_STOP on
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
${sessaoInicial(manifesto.responsavel)}
CREATE TABLE IF NOT EXISTS neia_operacao.e02107_publicacao (
  janela uuid NOT NULL, etapa text NOT NULL, commit_sha text NOT NULL, arquivo_sha text NOT NULL,
  responsavel uuid NOT NULL, registrada_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (janela, etapa)
);
REVOKE ALL ON neia_operacao.e02107_publicacao FROM PUBLIC, anon, authenticated, service_role;
DO $janela$
BEGIN
  IF EXISTS (SELECT FROM neia_operacao.e02107_publicacao
      WHERE janela <> ${janela} OR commit_sha <> ${commit} OR responsavel <> ${responsavel}) THEN
    RAISE EXCEPTION 'janela_commit_ou_responsavel_anterior_divergente';
  END IF;
  ${anterior ? "IF NOT EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = " + janela +
    " AND etapa = " + sqlText(anterior) + ") THEN RAISE EXCEPTION 'etapa_anterior_pendente'; END IF;" : ""}
  IF EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = ${janela}
      AND etapa = ${sqlText(etapa)} AND arquivo_sha <> '${digest}') THEN
    RAISE EXCEPTION 'arquivo_de_etapa_divergente';
  END IF;
END;
$janela$;
SELECT EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = ${janela}
  AND etapa = ${sqlText(etapa)}) AS ja_registrada \\gset
\\if :ja_registrada
\\echo E02107_ETAPA_JA_CONFIRMADA
\\else
${etapa === "preflight" ? "DO $estado$ BEGIN IF " + resumoInicial + " <> '" + prova.estadoMd5 +
  "' OR (SELECT count(*) FROM public.reservas_estoque WHERE status='ativa') <> 11 OR EXISTS (SELECT FROM public.lotes) THEN" +
  " RAISE EXCEPTION 'snapshot_inicial_divergente'; END IF; END $estado$;" : ""}
${ddl ? "DO $estado$ BEGIN IF EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version = " +
  sqlText(etapa) + " OR name = " + sqlText(nome) + ") THEN RAISE EXCEPTION 'historico_preexistente'; END IF; END $estado$;" : ""}
${codigo}
${ddl ? "INSERT INTO supabase_migrations.schema_migrations(version,name,statements) VALUES (" +
  sqlText(etapa) + "," + sqlText(nome) + ",ARRAY[" + sqlText(fonte) + "]);" : ""}
INSERT INTO neia_operacao.e02107_publicacao(janela,etapa,commit_sha,arquivo_sha,responsavel)
VALUES (${janela},${sqlText(etapa)},${commit},'${digest}',${responsavel});
\\endif
COMMIT;
SELECT etapa,commit_sha,arquivo_sha,registrada_em
FROM neia_operacao.e02107_publicacao WHERE janela = ${janela} AND etapa = ${sqlText(etapa)};
`;
}

function git(...args) {
  const resposta = spawnSync("git",args,{cwd:raiz,encoding:"utf8"});
  exigir(resposta.status === 0, "Não foi possível conferir o Git.");
  return resposta.stdout.trim();
}

function principal() {
  const [etapa, arquivo, modo] = process.argv.slice(2);
  exigir(etapas.includes(etapa) && arquivo && [undefined,"--executar"].includes(modo),
    "Uso: publicar.mjs <etapa> <manifesto.json> [--executar]");
  const manifesto = JSON.parse(readFileSync(arquivo,"utf8"));
  const prova = validarManifesto(manifesto,etapa);
  exigir(git("rev-parse","HEAD") === manifesto.commit && !git("status","--porcelain"), "Commit ou worktree divergente.");
  const sql = montarEtapa(etapa,manifesto,prova);
  if (modo !== "--executar") {
    console.log("Manifesto validado em simulação. Etapa: " + etapa + "; SHA-256 do roteiro: " + sha(sql));
    return;
  }
  const psql = process.env.NEIA_PSQL;
  const pgpass = process.env.NEIA_PGPASSFILE;
  const ca = process.env.NEIA_PGSSLROOTCERT;
  exigir([psql,pgpass,ca].every((p) => typeof p === "string" && isAbsolute(p)),
    "Configure os caminhos explícitos do psql, pgpass e certificado.");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)));
  Object.assign(env,{ PGPASSFILE:pgpass, PGSSLROOTCERT:ca, PGSSLMODE:"verify-full", PGCONNECT_TIMEOUT:"10", PGCLIENTENCODING:"UTF8" });
  const r = spawnSync(psql,["-X","--no-password","-h",host,"-p","5432","-d","postgres","-U","postgres","-f","-"],
    {cwd:raiz,env,input:sql,stdio:["pipe","inherit","inherit"],encoding:"utf8"});
  exigir(r.status === 0, "Etapa interrompida. Confira o registro da janela antes de retomar.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { principal(); } catch (erro) { console.error(erro.message); process.exitCode = 1; }
}
