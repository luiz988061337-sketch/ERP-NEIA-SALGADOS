/**
 * Testes locais da verificação pós-build de homologação.
 * Somente arquivos temporários e valores fictícios: sem rede, sem segredos.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const VERIFICADOR = fileURLToPath(new URL("./verificar-bundle-homolog.mjs", import.meta.url));
const CHAVE_VALIDA = "sb_publishable_ficticia_para_testes";
const JWT_TRUNCADO = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";

function verificar(conteudo) {
  const dir = mkdtempSync(join(tmpdir(), "neia-bundle-"));
  try {
    writeFileSync(join(dir, "app.js"), conteudo, "utf8");
    const r = spawnSync(process.execPath, [VERIFICADOR, dir], {
      encoding: "utf8",
      env: { ...process.env, VITE_SUPABASE_PUBLISHABLE_KEY: CHAVE_VALIDA },
    });
    return { status: r.status, saida: `${r.stdout ?? ""}${r.stderr ?? ""}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("bundle de homologação com chave publishable íntegra passa", () => {
  const r = verificar(
    `const env={VITE_SUPABASE_PROJECT_ID:"lflzlcqinarrcgncafol",` +
      `VITE_SUPABASE_PUBLISHABLE_KEY:"${CHAVE_VALIDA}"};`,
  );
  assert.equal(r.status, 0, r.saida);
  assert.match(r.saida, /chave publishable íntegra/);
});

test("bundle com header JWT truncado é bloqueado", () => {
  const r = verificar(
    `const env={VITE_SUPABASE_PROJECT_ID:"lflzlcqinarrcgncafol",` +
      `VITE_SUPABASE_PUBLISHABLE_KEY:"${JWT_TRUNCADO}"};`,
  );
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /header JWT truncado/);
});

test("bundle com chave publishable de formato inválido é bloqueado", () => {
  const r = verificar(
    `const env={VITE_SUPABASE_PROJECT_ID:"lflzlcqinarrcgncafol",` +
      `VITE_SUPABASE_PUBLISHABLE_KEY:"chave-errada"};`,
  );
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /VITE_SUPABASE_PUBLISHABLE_KEY inválida/);
});

test("bundle com chave publishable divergente da oficial é bloqueado", () => {
  const r = verificar(
    `const env={VITE_SUPABASE_PROJECT_ID:"lflzlcqinarrcgncafol",` +
      `VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_outra_chave"};`,
  );
  assert.equal(r.status, 1, r.saida);
  assert.match(r.saida, /chave do bundle diverge da oficial/);
});
