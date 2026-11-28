import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  avaliarFlags,
  EXCECAO_0144_AUTORIZADA,
  FLAGS_CUT_OVER_APROVADO,
} from "./verificar-flags-publicacao.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const BASE = { ...FLAGS_CUT_OVER_APROVADO, VITE_DEMO_PREVIEW: "0", VITE_NEIA_AMBIENTE: "homologacao" };

test("flags do corte aprovado liberam a publicação", () => {
  const r = avaliarFlags({ exigir: "homologacao", raiz: RAIZ, env: BASE });
  assert.equal(r.ok, true, r.motivo);
});

test("flag 0144 ligada bloqueia a publicação", () => {
  const r = avaliarFlags({
    exigir: "homologacao",
    raiz: RAIZ,
    env: { ...BASE, VITE_FF_PDV_CONTRATO_0144: "on" },
  });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /0144/);
});

test("exceção autorizada exige a flag 0144 efetivamente ligada", () => {
  const autorizada = { ...BASE, VITE_FF_PDV_CONTRATO_0144: "on", NEIA_EXCECAO_0144: EXCECAO_0144_AUTORIZADA };
  assert.equal(
    avaliarFlags({ exigir: "homologacao", raiz: RAIZ, env: autorizada, permitir0144: true }).ok,
    true,
  );
  assert.equal(
    avaliarFlags({
      exigir: "homologacao",
      raiz: RAIZ,
      env: { ...autorizada, VITE_FF_PDV_CONTRATO_0144: "off" },
      permitir0144: true,
    }).ok,
    false,
  );
  assert.equal(
    avaliarFlags({ exigir: "homologacao", raiz: RAIZ, env: autorizada }).ok,
    false,
    "sem o marcador de exceção a barreira padrão continua bloqueando",
  );
});

test("qualquer flag do corte divergente bloqueia", () => {
  for (const chave of Object.keys(FLAGS_CUT_OVER_APROVADO)) {
    const r = avaliarFlags({
      exigir: "homologacao",
      raiz: RAIZ,
      env: { ...BASE, [chave]: "divergente" },
    });
    assert.equal(r.ok, false, `${chave} deveria bloquear`);
  }
});

test("modo demonstração e ambiente divergente bloqueiam", () => {
  assert.equal(
    avaliarFlags({ exigir: "homologacao", raiz: RAIZ, env: { ...BASE, VITE_DEMO_PREVIEW: "1" } }).ok,
    false,
  );
  assert.equal(
    avaliarFlags({
      exigir: "homologacao",
      raiz: RAIZ,
      env: { ...BASE, VITE_NEIA_AMBIENTE: "producao" },
    }).ok,
    false,
  );
});

test("qualquer exigência diferente de homologação falha fechado", () => {
  assert.equal(avaliarFlags({ exigir: "producao", raiz: RAIZ, env: BASE }).ok, false);
  assert.equal(avaliarFlags({ exigir: "", raiz: RAIZ, env: BASE }).ok, false);
});
