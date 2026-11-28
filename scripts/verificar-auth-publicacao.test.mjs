import assert from "node:assert/strict";
import test from "node:test";
import { verificarAuth } from "./verificar-auth-publicacao.mjs";

const URL = "https://lflzlcqinarrcgncafol.supabase.co";
const CHAVE = "sb_publishable_ficticia_para_testes";

function fetchFicticio(status) {
  const chamadas = [];
  return {
    chamadas,
    fetch: async (url, opcoes) => {
      chamadas.push({ url, opcoes });
      return { status };
    },
  };
}

test("/auth/v1/settings 200 libera a barreira", async () => {
  const f = fetchFicticio(200);
  const r = await verificarAuth({ url: URL, chave: CHAVE, fetchImpl: f.fetch });
  assert.equal(r.ok, true);
  assert.equal(f.chamadas[0].url, `${URL}/auth/v1/settings`);
  assert.equal(f.chamadas[0].opcoes.headers.apikey, CHAVE);
});

test("401, 500 e falha de rede bloqueiam", async () => {
  for (const status of [401, 500]) {
    const f = fetchFicticio(status);
    const r = await verificarAuth({ url: URL, chave: CHAVE, fetchImpl: f.fetch });
    assert.equal(r.ok, false);
    assert.match(r.motivo, new RegExp(`HTTP ${status}`));
  }
  const r = await verificarAuth({
    url: URL,
    chave: CHAVE,
    fetchImpl: async () => {
      throw new Error("rede");
    },
  });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /falha de rede/);
});

test("configuração ausente ou chave inválida bloqueia sem chamar a rede", async () => {
  const f = fetchFicticio(200);
  assert.equal(
    (await verificarAuth({ url: "", chave: CHAVE, fetchImpl: f.fetch })).ok,
    false,
  );
  assert.equal(
    (await verificarAuth({ url: URL, chave: "JWT-truncado", fetchImpl: f.fetch })).ok,
    false,
  );
  assert.equal(f.chamadas.length, 0);
});
