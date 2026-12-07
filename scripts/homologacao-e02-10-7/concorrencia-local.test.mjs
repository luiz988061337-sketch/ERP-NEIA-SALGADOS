import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";

const psql = process.argv[2];
assert(psql && process.env.PGHOST === "127.0.0.1" && /^\d+$/.test(process.env.PGPORT ?? ""));
const alvos = JSON.parse(readFileSync(new URL("pedidos-autorizados.json",import.meta.url),"utf8"));
const processos = new Set();
function conectar(nome) {
  const p = spawn(psql,["-X","-qAt","--no-password","-d","neia_e02107_ensaio","-v","ON_ERROR_STOP=1"],{
    env: { ...process.env, PGAPPNAME: nome }, stdio: ["pipe","pipe","pipe"],
  });
  processos.add(p);
  let texto = "", erro = "", terminou = false;
  p.stdout.on("data", (dados) => texto += dados.toString());
  p.stderr.on("data", (dados) => erro += dados.toString());
  p.on("close", () => (terminou = true, processos.delete(p)));
  return {
    enviar: (sql) => p.stdin.write(sql + "\n"),
    fechar: () => p.stdin.end(),
    terminou: () => terminou,
    texto: () => texto,
    erro: () => erro,
  };
}

async function esperar(condicao, mensagem) {
  const inicio = Date.now();
  while (Date.now() - inicio < 5000) {
    if (condicao()) return;
    await setTimeout(40);
  }
  throw new Error(mensagem);
}

const iniciar = `
BEGIN;
SET LOCAL lock_timeout='8s';
DO $$ BEGIN
  IF current_database() <> 'neia_e02107_ensaio' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
    RAISE EXCEPTION 'somente o ensaio local';
  END IF;
END $$;
SELECT set_config('request.jwt.claim.sub',(SELECT user_id::text FROM public.user_roles WHERE role='admin'),true);
`;
const alvo51 = alvos.find((a) => a.numero === 1013);
const alvo53 = alvos.find((a) => a.numero === 1023);
const casos = [
  ["0151", "reconciliar_reserva_historica('" + alvo51.reserva_id + "','ensaio concorrência',md5('ensaio51')::uuid,'local')", "reconciliada", "ja_reconciliada"],
  ["0153", "encerrar_pedido_teste_reserva_sem_proveniencia('" + alvo53.pedido_id + "','ensaio concorrência','local',md5('ensaio53')::uuid)", "encerrado", "ja_encerrado"],
];

try {
  for (const [versao, chamada, esperado, replay] of casos) {
    const a = conectar("e02107-a-" + versao);
    const b = conectar("e02107-b-" + versao);
    const monitor = conectar("e02107-monitor");
    const sql = "SELECT 'resultado=' || (public." + chamada + "->>'status');";
    a.enviar(iniciar + sql);
    await esperar(() => a.texto().includes("resultado=") || a.terminou(), "A primeira sessão não respondeu.");
    assert.match(a.texto(), new RegExp("^resultado=" + esperado + "$", "m"), a.erro());
    b.enviar(iniciar + sql);
    monitor.enviar(`
DO $$
DECLARE tentativa integer;
BEGIN
  FOR tentativa IN 1..35 LOOP
    PERFORM pg_stat_clear_snapshot();
    IF EXISTS (SELECT FROM pg_stat_activity WHERE application_name='e02107-b-${versao}' AND wait_event_type='Lock') THEN
      RETURN;
    END IF;
    PERFORM pg_sleep(0.05);
  END LOOP;
  RAISE EXCEPTION 'a segunda sessão não aguardou o bloqueio';
END $$;
SELECT 'esperou-lock';`);
    await esperar(() => monitor.texto().includes("esperou-lock") || monitor.terminou(), "Monitor sem resposta.");
    assert.match(monitor.texto(), /esperou-lock/, monitor.erro());
    assert.doesNotMatch(b.texto(), /resultado=/);
    monitor.fechar();
    a.enviar("ROLLBACK;");
    a.fechar();
    b.enviar(sql + "\nROLLBACK;");
    b.fechar();
    await esperar(() => b.terminou(), "A segunda sessão não respondeu ao rollback.");
    assert.deepEqual(b.texto().match(/^resultado=.*$/gm), ["resultado=" + esperado, "resultado=" + replay], b.erro());
    console.log("E02107_CONCORRENCIA_" + versao + "_OK");
  }
} finally {
  for (const processo of processos) processo.kill();
}
