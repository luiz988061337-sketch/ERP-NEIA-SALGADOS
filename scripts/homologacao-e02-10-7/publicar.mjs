import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const projeto = "lflzlcqinarrcgncafol";
export const host = "api.supabase.com";
export const endpoint = "https://" + host + "/v1/projects/" + projeto + "/database/query";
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
const baseObrigatoria = "fddfbeaa5166867a5e2bc6b58d5af545103fe57f";
const sqlEstado = readFileSync(join(base,"estado-publicacao.sql"),"utf8").trim().replace(/;$/, "");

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
    Date.parse(m.restauracao.concluidaEm) <= Date.now() &&
    Number.isFinite(Date.parse(m.inicio)), "Backup e restauração de prova inválidos.");
  for (const [arquivo, esperado] of [
    [m.backup.manifestoArquivo, m.backup.sha256],
    [m.restauracao.relatorioArquivo, m.restauracao.sha256],
    [m.snapshot.arquivo, m.snapshot.sha256],
  ]) {
    exigir(typeof arquivo === "string" && isAbsolute(arquivo) &&
      sha(readFileSync(arquivo)) === esperado, "Evidência ausente ou com hash divergente.");
  }
  const inventario = JSON.parse(readFileSync(m.backup.manifestoArquivo,"utf8"));
  exigir(Array.isArray(inventario) && inventario.some(({file}) => file === "database-full.dump"),
    "Manifesto nativo sem dump integral.");
  for (const {file, size, sha256: esperado} of inventario) {
    exigir(typeof file === "string" && file !== "." && file !== ".." && file === basename(file) &&
      typeof esperado === "string" && sha256.test(esperado.toLowerCase()), "Entrada inválida no manifesto do backup.");
    const conteudo = readFileSync(join(dirname(m.backup.manifestoArquivo),file));
    exigir(conteudo.length === size && sha(conteudo) === esperado.toLowerCase(), "Artefato do backup divergente: " + file);
  }
  const restauracao = JSON.parse(readFileSync(m.restauracao.relatorioArquivo,"utf8"));
  exigir(restauracao.Status === "RESTAURACAO_INTEGRAL_VERIFICADA" && restauracao.Projeto === projeto &&
    restauracao.Inventario?.pdv_0145_md5 === identificacaoFinanceira, "Relatório da restauração incompatível.");
  const prova = JSON.parse(readFileSync(m.snapshot.arquivo,"utf8"));
  exigir(prova.projeto === projeto && prova.pedidosSha256 === sha(JSON.stringify(autorizados)) &&
    prova.backupSha256 === m.backup.sha256 && /^[a-f0-9]{32}$/.test(prova.estadoMd5) &&
    /^[a-f0-9]{32}$/.test(prova.estadoAfetadoMd5),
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
  return "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL search_path = pg_catalog, public, extensions; " +
    "SET LOCAL TIME ZONE 'UTC'; SET LOCAL DateStyle = 'ISO, YMD'; SELECT jsonb_build_object(" +
    "'projeto','" + projeto + "','backupSha256','" + backupSha256 + "','pedidosSha256','" +
    sha(JSON.stringify(autorizados)) + "','estadoMd5'," + resumoInicial +
    ",'estadoAfetadoMd5',(" + sqlEstado + ")); ROLLBACK;";
}

function sessaoInicial(responsavel) {
  return `
DO $janela$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres' OR session_user <> 'postgres'
     OR NOT public.has_role('${responsavel}'::uuid,'admin') THEN
    RAISE EXCEPTION 'banco_executor_ou_responsavel_divergente';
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

function montarEtapaSql(etapa, manifesto, prova) {
  const { ddl, codigo, fonte, nome } = sqlDaEtapa(etapa);
  const anterior = etapas[etapas.indexOf(etapa)-1];
  const janela = sqlText(manifesto.janela);
  const commit = sqlText(manifesto.commit);
  const responsavel = sqlText(manifesto.responsavel);
  const digest = sha(fonte ?? codigo);
  const comando = codigo ? "EXECUTE " + sqlText(codigo) + ";" : "";
  return `
DO $etapa$
BEGIN
  IF EXISTS (SELECT FROM neia_operacao.e02107_publicacao
      WHERE janela <> ${janela} OR commit_sha <> ${commit} OR responsavel <> ${responsavel}) THEN
    RAISE EXCEPTION 'janela_commit_ou_responsavel_anterior_divergente';
  END IF;
  ${anterior ? "IF NOT EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = " + janela +
    " AND etapa = " + sqlText(anterior) + ") THEN RAISE EXCEPTION 'etapa_anterior_pendente'; END IF;" : ""}
  IF EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = ${janela}
      AND etapa = ${sqlText(etapa)}) THEN
    IF NOT EXISTS (SELECT FROM neia_operacao.e02107_publicacao WHERE janela = ${janela}
        AND etapa = ${sqlText(etapa)} AND arquivo_sha = '${digest}') THEN
      RAISE EXCEPTION 'arquivo_de_etapa_divergente';
    END IF;
    ${ddl ? "IF NOT EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version = " +
      sqlText(etapa) + " AND name = " + sqlText(nome) + " AND statements = ARRAY[" + sqlText(fonte) +
      "]) THEN RAISE EXCEPTION 'historico_de_etapa_divergente'; END IF;" : ""}
    RETURN;
  END IF;
  ${etapa === "preflight" ? "IF " + resumoInicial + " IS DISTINCT FROM " + sqlText(prova.estadoMd5) +
  " OR (" + sqlEstado + ") IS DISTINCT FROM " + sqlText(prova.estadoAfetadoMd5) +
  " OR (SELECT count(*) FROM public.reservas_estoque WHERE status='ativa') <> 11 OR EXISTS (SELECT FROM public.lotes) THEN" +
  " RAISE EXCEPTION 'snapshot_inicial_divergente'; END IF;" : ""}
  ${ddl ? "IF EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version = " +
  sqlText(etapa) + " OR name = " + sqlText(nome) + ") THEN RAISE EXCEPTION 'historico_preexistente'; END IF;" : ""}
  ${comando}
  ${ddl ? "INSERT INTO supabase_migrations.schema_migrations(version,name,statements) VALUES (" +
  sqlText(etapa) + "," + sqlText(nome) + ",ARRAY[" + sqlText(fonte) + "]);" : ""}
  INSERT INTO neia_operacao.e02107_publicacao(janela,etapa,commit_sha,arquivo_sha,responsavel)
  VALUES (${janela},${sqlText(etapa)},${commit},'${digest}',${responsavel});
END;
$etapa$;
`;
}

function montarTransacao(sequencia, manifesto, prova) {
  return `
BEGIN;
SET LOCAL search_path = pg_catalog, public, extensions;
SET LOCAL standard_conforming_strings = on;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SET LOCAL lock_timeout = '3s';
${sessaoInicial(manifesto.responsavel)}
DO $bloqueios$
DECLARE relacao record;
BEGIN
  FOR relacao IN
    SELECT n.nspname, c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r','p')
      AND (n.nspname IN ('public','neia_operacao','supabase_migrations')
           OR (n.nspname,c.relname) = ('auth','users'))
    ORDER BY n.nspname,c.relname
  LOOP
    EXECUTE format('LOCK TABLE %I.%I IN SHARE ROW EXCLUSIVE MODE NOWAIT', relacao.nspname,relacao.relname);
  END LOOP;
END;
$bloqueios$;
CREATE TABLE IF NOT EXISTS neia_operacao.e02107_publicacao (
  janela uuid NOT NULL, etapa text NOT NULL, commit_sha text NOT NULL, arquivo_sha text NOT NULL,
  responsavel uuid NOT NULL, registrada_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (janela, etapa)
);
REVOKE ALL ON neia_operacao.e02107_publicacao FROM PUBLIC, anon, authenticated, service_role;
${sequencia.map((etapa) => montarEtapaSql(etapa,manifesto,prova)).join("\n")}
DO $financeiro$
BEGIN
  IF md5(pg_get_functiondef('public.registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)'::regprocedure))
    IS DISTINCT FROM '${identificacaoFinanceira}' THEN
    RAISE EXCEPTION 'contrato_0145_divergente_apos_publicacao';
  END IF;
END;
$financeiro$;
COMMIT;
${sqlConsultarRegistro(manifesto)}
`;
}

export function montarEtapa(etapa, manifesto, prova) {
  return montarTransacao([etapa],manifesto,prova);
}

export function montarJanela(manifesto, prova) {
  return montarTransacao(etapas,manifesto,prova);
}

export function sqlConsultarRegistro(manifesto) {
  return `SELECT etapa, commit_sha, arquivo_sha, registrada_em
FROM neia_operacao.e02107_publicacao
WHERE janela = ${sqlText(manifesto.janela)} AND responsavel = ${sqlText(manifesto.responsavel)}
ORDER BY registrada_em, etapa;`;
}

export async function enviarPelaGestao(sql, token, requisicao = fetch) {
  exigir(typeof token === "string" && token.trim(), "Credencial de gestão do Supabase indisponível.");
  try {
    const resposta = await requisicao(endpoint,{
      method:"POST", redirect:"error",
      headers:{ Authorization:"Bearer " + token, "Content-Type":"application/json" },
      body:JSON.stringify({query:sql}),
      signal:AbortSignal.timeout(50_000),
    });
    exigir(resposta.ok, "Resposta HTTP " + resposta.status + ".");
    return await resposta.json();
  } catch (erro) {
    const detalhe = /^Resposta HTTP \d+\.$/.test(erro.message) ? " " + erro.message : "";
    throw new Error("Envio interrompido." + detalhe + " Confira o diário antes de retomar.");
  }
}

function git(...args) {
  const resposta = spawnSync("git",args,{cwd:raiz,encoding:"utf8"});
  exigir(resposta.status === 0, "Não foi possível conferir o Git.");
  return resposta.stdout.trim();
}

async function principal() {
  const [arquivo, modo] = process.argv.slice(2);
  exigir(arquivo && [undefined,"--emitir","--executar"].includes(modo),
    "Uso: publicar.mjs <manifesto.json> [--emitir|--executar]");
  const manifesto = JSON.parse(readFileSync(arquivo,"utf8"));
  const prova = validarManifesto(manifesto,"preflight");
  exigir(git("rev-parse","HEAD") === manifesto.commit && !git("status","--porcelain"), "Commit ou worktree divergente.");
  exigir(git("merge-base",baseObrigatoria,manifesto.commit) === baseObrigatoria &&
    manifesto.commit !== baseObrigatoria, "Checkpoint da adaptação não descende da base autorizada.");
  const sql = montarJanela(manifesto,prova);
  if (modo === "--executar") console.log(JSON.stringify(await enviarPelaGestao(sql,process.env.SUPABASE_ACCESS_TOKEN)));
  else if (modo === "--emitir") process.stdout.write(sql);
  else console.log("Manifesto validado em simulação. SHA-256 do roteiro: " + sha(sql));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((erro) => { console.error(erro.message); process.exitCode = 1; });
}
