#!/usr/bin/env node
/** Investigação SOMENTE LEITURA em homologação; não executa RPC nem escrita. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
const perfil = "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\neia-chrome-profile";
if (!chrome || !existsSync(perfil))
  throw new Error("Navegador ou perfil local de conferência ausente.");
const navegador = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  userDataDir: perfil,
  args: ["--disable-gpu", "--no-first-run", "--no-sandbox"],
});
try {
  const pagina = await navegador.newPage();
  await pagina.goto("http://127.0.0.1:8172/admin#estoque-salgados", {
    waitUntil: "domcontentloaded",
  });
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (new URL(pagina.url()).pathname === "/auth") throw new Error("Sessão local expirada.");
  const relatorio = await pagina.evaluate(async () => {
    const { supabase } = await import("/src/integrations/supabase/client.ts");
    if (!supabase.supabaseUrl.includes("lflzlcqinarrcgncafol"))
      throw new Error("Destino diferente de homologação: investigação bloqueada.");
    const falha = (error, etapa) => {
      if (error) throw new Error(`${etapa}: ${error.message}`);
    };
    const produtos = await supabase
      .from("produtos")
      .select("id, nome, estoque")
      .ilike("nome", "bolinho de calabresa");
    falha(produtos.error, "produtos");
    const ids = produtos.data.map((produto) => produto.id);
    const inicio = "2026-12-02T00:00:00-03:00";
    const fim = "2026-12-02T23:59:59.999999-03:00";
    const movimentos = ids.length
      ? await supabase
          .from("estoque_movimentacoes")
          .select(
            "id, produto_id, lote_id, tipo, quantidade, saldo_anterior, saldo_posterior, referencia_id, referencia_tipo, usuario_id, observacao, created_at, processada_em",
          )
          .in("produto_id", ids)
          .gte("created_at", inicio)
          .lte("created_at", fim)
          .order("created_at")
      : { data: [], error: null };
    falha(movimentos.error, "movimentos");
    const operacoes = ids.length
      ? await supabase
          .from("estoque_mov_operacoes")
          .select(
            "chave_idempotencia, produto_id, tipo, quantidade, motivo, movimento_id, actor, created_at",
          )
          .in("produto_id", ids)
          .gte("created_at", inicio)
          .lte("created_at", fim)
          .order("created_at")
      : { data: [], error: null };
    falha(operacoes.error, "operações 0107");
    const movimentoIds = operacoes.data.map((operacao) => operacao.movimento_id);
    const mov = movimentoIds.length
      ? await supabase
          .from("estoque_mov")
          .select("id, produto_id, tipo, quantidade, motivo, created_by, created_at")
          .in("id", movimentoIds)
      : { data: [], error: null };
    falha(mov.error, "estoque_mov");
    const lotes = ids.length
      ? await supabase
          .from("lotes")
          .select(
            "id, produto_id, codigo, quantidade, restante, produzido_em, validade, status, created_at",
          )
          .in("produto_id", ids)
      : { data: [], error: null };
    falha(lotes.error, "lotes");
    const adminLogs = await supabase
      .from("admin_logs")
      .select("id, acao, actor, detalhe, created_at")
      .eq("acao", "estoque_mov")
      .gte("created_at", inicio)
      .lte("created_at", fim)
      .order("created_at");
    falha(adminLogs.error, "admin_logs");
    return {
      destino: "homologacao:lflzlcqinarrcgncafol",
      acesso: "somente_leitura",
      produtos: produtos.data,
      movimentos: movimentos.data,
      operacoes0107: operacoes.data,
      estoqueMov0107: mov.data,
      lotes: lotes.data,
      adminLogs: adminLogs.data,
    };
  });
  const diretorio = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01");
  mkdirSync(diretorio, { recursive: true });
  const caminho = join(diretorio, "investigacao-e02-8c1-entradas-sem-lote.json");
  writeFileSync(caminho, JSON.stringify(relatorio, null, 2) + "\n", "utf8");
  console.log(
    `INVESTIGACAO_E02_8C1_OK (${relatorio.movimentos.length} movimentos, ${relatorio.operacoes0107.length} operações 0107)`,
  );
} finally {
  await navegador.close();
}
