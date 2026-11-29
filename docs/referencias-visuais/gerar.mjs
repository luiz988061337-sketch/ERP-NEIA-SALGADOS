import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { modules } from "./modulos.mjs";
import { stock } from "./estoque.mjs";
import { phaseOne } from "./fase-1.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const catalogPath = join(here, "catalogo.json");
if (existsSync(catalogPath) && JSON.parse(readFileSync(catalogPath, "utf8")).some(item => item.approvedOn)) {
  throw new Error("Os PNGs v01 já foram aprovados. Use gerar-galeria.mjs para atualizar a galeria e o índice a partir dos originais.");
}
const [browserPath, utilityCss, packageRoot = repo] = process.argv.slice(2);
if (!browserPath || !utilityCss) {
  throw new Error("Informe o executável do Chromium e o CSS styles-*.css compilado pelo ERP.");
}
const dependency = createRequire(join(resolve(packageRoot), "package.json"));
const esbuild = dependency("esbuild");
const puppeteer = dependency("puppeteer-core");
const React = dependency("react");
const { renderToStaticMarkup } = dependency("react-dom/server");
const icons = dependency("lucide-react");

const { outputFiles } = await esbuild.build({
  absWorkingDir: repo,
  entryPoints: [join(here, "shell.tsx")],
  bundle: true,
  write: false,
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  nodePaths: [join(resolve(packageRoot), "node_modules")],
  jsxDev: false,
  plugins: [{
    name: "router-local-da-galeria",
    setup(build) {
      build.onResolve({ filter: /^@tanstack\/react-router$/ }, () => ({ path: "router", namespace: "galeria" }));
      build.onLoad({ filter: /^router$/, namespace: "galeria" }, () => ({
        contents: [
          'import React from "react";',
          'export const useLocation = () => ({ pathname: "", hash: "" });',
          'export const Link = React.forwardRef(({ to, hash, preload, hashScrollIntoView, resetScroll, activeOptions, ...props }, ref) => React.createElement("a", { ...props, ref, href: to + (hash ? "#" + hash : "") }));',
        ].join("\n"),
        resolveDir: resolve(packageRoot),
      }));
    },
  }],
});
const shellPath = join(here, "v01", ".shell-render.cjs");
writeFileSync(shellPath, outputFiles[0].text);
const { renderShell } = dependency(shellPath);
const { unlinkSync } = await import("node:fs");
unlinkSync(shellPath);

const read = (path) => readFileSync(path, "utf8");
const imgData = (path, mime) => "data:" + mime + ";base64," + readFileSync(path).toString("base64");
const fonts = [["Baloo 2", "Baloo2.ttf"], ["Nunito Sans", "NunitoSans.ttf"]].map(([name, file]) =>
  "@font-face{font-family:'" + name + "';font-weight:400 900;src:url(" + imgData(join(here, "fontes", file), "font/ttf") + ") format('truetype');font-display:block;}"
).join("");
const styles = fonts + read(resolve(utilityCss)) + read(join(repo, "src/components/admin/dashboard-a01.css")) +
  read(join(here, "referencia.css"));
const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const icon = (name, size = 17) => {
  if (!icons[name]) throw new Error("Ícone Lucide desconhecido: " + name);
  return renderToStaticMarkup(React.createElement(icons[name], { size, "aria-hidden": true }));
};
const outputDir = join(here, "v01");

function cell(value) {
  const [prefix, label] = value.split("|");
  if (prefix.startsWith("photo:")) {
    const photo = join(repo, "src/routes/preview/fotos", prefix.slice(6));
    return '<span class="photo-cell"><img alt="" src="' + imgData(photo, "image/jpeg") + '">' + escape(label) + "</span>";
  }
  if (["green", "blue", "gold", "red", "soft"].includes(prefix)) {
    return '<span class="badge ' + prefix + '"><i></i>' + escape(label) + "</span>";
  }
  if (value.includes("R$")) {
    const tone = value.startsWith("+") ? " positive" : value.startsWith("−") ? " negative" : "";
    return '<span class="number' + tone + '">' + escape(value) + "</span>";
  }
  return escape(value);
}
function panel(title, pictogram, content) {
  return '<section class="neia-a01-cartao panel"><div class="panel-heading"><h2>' +
    icon(pictogram, 19) + escape(title) + "</h2></div>" + content + "</section>";
}
function table([title, headers, rows, pictogram], filters = []) {
  if (rows.some((row) => row.length !== headers.length)) throw new Error("Colunas divergentes: " + title);
  const filterRow = filters.length ? '<div class="filter-row">' + filters.map((filter, index) =>
    '<button type="button" class="filter">' + icon(index === 0 ? "Filter" : "ChevronDown", 15) + escape(filter) + "</button>"
  ).join("") + "</div>" : "";
  const headings = headers.map((name) => '<th scope="col">' + escape(name) + "</th>").join("");
  const entries = rows.map((row) => "<tr>" + row.map((value) => "<td>" + cell(value) + "</td>").join("") + "</tr>").join("");
  return panel(title, pictogram, filterRow + '<div class="table-wrap"><table><thead><tr>' + headings +
    "</tr></thead><tbody>" + entries + "</tbody></table></div>");
}
function metrics(entries) {
  return '<div class="cards">' + entries.map(([label, value, description, pictogram, tone]) =>
    '<section class="neia-a01-metrica metric' + (tone ? " metric-" + tone : "") + '"><span>' + icon(pictogram) +
    escape(label) + "</span><strong>" + escape(value) + "</strong><small>" + escape(description) + "</small></section>"
  ).join("") + "</div>";
}
function tabs(entries, selected = 0) {
  return '<nav class="tabs" aria-label="Seções do módulo">' + entries.map((label, index) =>
    '<button type="button"' + (index === selected ? ' aria-current="page"' : "") + ">" + escape(label) + "</button>"
  ).join("") + "</nav>";
}
function fields(entries, extraClass = "") {
  return '<div class="controls ' + extraClass + '">' + entries.map(([label, value]) =>
    "<label>" + escape(label) + '<span class="field">' + escape(value) + "</span></label>"
  ).join("") + "</div>";
}
function summary(entries) {
  return '<dl class="summary">' + entries.map(([label, value]) =>
    "<div><dt>" + escape(label) + "</dt><dd>" + escape(value) + "</dd></div>"
  ).join("") + "</dl>";
}
function notice(message) {
  if (!message) return "";
  const [tone, label] = message.split("|");
  return '<div class="notice ' + escape(tone) + '">' + escape(label) + "</div>";
}
function action(label, pictogram = "ArrowRight") {
  return '<div class="actions"><button type="button" class="action primary">' + icon(pictogram) +
    escape(label) + "</button></div>";
}
function detail(spec) {
  const [title, lead, entries, message, button] = spec.detail;
  if (spec.variant === "forecast") {
    return panel(title, "SlidersHorizontal", '<div class="detail-lead">' + escape(lead) + "</div>" +
      fields(entries.slice(0, 3), "scenario") + summary(entries.slice(3)) + notice(message) +
      '<div class="actions"><button type="button" class="action primary">' + icon("Calculator") +
      'Simular cenário</button><button type="button" class="action">' + icon("ClipboardCheck") + escape(button) + "</button></div>");
  }
  const displayFields = spec.fields ?? (spec.variant === "fields" ? entries : []);
  const emphasis = spec.emphasis ? '<div class="entry-total"><span>' + escape(spec.emphasis[0]) +
    "</span><strong>" + escape(spec.emphasis[1]) + "</strong></div>" : "";
  const check = spec.check ? '<label class="check-row"><input type="checkbox" checked> ' + escape(spec.check) + "</label>" : "";
  const facts = displayFields === entries ? "" : summary(entries);
  return panel(title, "ClipboardCheck", '<div class="detail-lead">' + escape(lead) + "</div>" +
    (displayFields.length ? fields(displayFields) : "") + emphasis + facts + notice(message) + check + action(button));
}

function forecast(spec) {
  const axis = [52, 90, 128, 166, 204].map((y) => '<path d="M54 ' + y + ' H930"/>').join("");
  const hours = ["10h", "12h", "14h", "16h", "18h", "20h", "22h"].map((hour, index) =>
    '<text x="' + (58 + 140 * index) + '" y="225" text-anchor="middle">' + hour + "</text>"
  ).join("");
  const labels = [0, 40, 80, 120, 160].map((label, index) =>
    '<text x="43" y="' + (208 - 38 * index) + '" text-anchor="end">' + label + "</text>"
  ).join("");
  const svg = '<svg class="chart" viewBox="0 0 940 236" role="img" aria-label="Demanda prevista, pico entre 17h e 19h">' +
    '<g fill="none" stroke="#34404a">' + axis + '</g><path fill="#ffd252" opacity=".12" d="M58 168 198 147 338 157 478 107 618 38 758 101 898 156 898 184 758 138 618 77 478 139 338 181 198 177 58 190Z"/>' +
    '<path fill="none" stroke="#ffd252" stroke-width="3" stroke-linejoin="round" d="M58 178 198 161 338 167 478 125 618 58 758 120 898 169"/>' +
    '<circle cx="618" cy="58" r="5" fill="#ffd252"/>' + labels + hours + "</svg>";
  const chart = panel("Demanda prevista por horário", "ChartNoAxesCombined",
    '<p class="muted">Amanhã • unidades por hora • faixa estimada</p>' + svg);
  return '<div class="content-grid"><div class="stack">' + chart + table(spec.table) +
    '</div><div class="stack">' + detail(spec) + table(spec.secondary) + "</div></div>";
}
function chat() {
  const history = panel("Histórico", "History", action("Nova consulta", "Plus") +
    '<ul class="history"><li aria-current="true">Quais sabores estão abaixo do mínimo?<br><span class="muted">Hoje • 15:18</span></li>' +
    '<li>Como foram as vendas desta semana?<br><span class="muted">Hoje • 10:25</span></li><li>Quais entregas ainda estão pendentes?<br><span class="muted">27 de novembro</span></li></ul>');
  const conversation = panel("Consulta da operação", "MessagesSquare",
    '<div class="bubble question"><strong>Você</strong><p>Quais sabores estão abaixo do mínimo hoje?</p></div>' +
    '<div class="bubble"><strong>Néia Inteligência</strong><p>Em 28/11, às 15:15, dois sabores estavam abaixo do mínimo cadastrado.</p>' +
    summary([["Mini pastel de carne", "40 un. disponíveis / mínimo 100"], ["Kibe", "90 un. disponíveis / mínimo 100"]]) +
    '<p class="muted">Disponível é o físico menos o reservado. O mínimo da mini empada de frango ainda precisa ser cadastrado.</p></div>' +
    '<h3 class="mini-heading">Perguntas sugeridas</h3><div class="filter-row"><button class="filter">Vendas desta semana</button><button class="filter">Fila da produção</button><button class="filter">Entregas pendentes</button><button class="filter">Contas a vencer</button></div>' +
    '<div class="composer"><span class="field">Pergunte sobre a operação…</span><button class="action primary" aria-label="Enviar pergunta">' + icon("Send") + "</button></div>");
  const sources = panel("Fontes e período", "Database",
    summary([["Fonte", "Estoque de Salgados"], ["Data e hora", "28/11/2026 • 15:15"], ["Campos", "Físico, reservado e mínimo"], ["Situação", "Fonte ilustrativa"]]) +
    '<h3 class="mini-heading">Ação sugerida</h3><p class="muted">Revisar a reposição de mini pastel de carne e kibe com o responsável pelo estoque.</p>' +
    notice("gold|A tarefa é criada após aprovação humana.") + action("Revisar sugestão", "ClipboardCheck"));
  return '<div class="chat-grid">' + history + conversation + sources + "</div>";
}
function body(spec) {
  const header = '<div class="neia-a01-cabecalho intro"><div><h1>' + escape(spec.title) + "</h1><p>" +
    escape(spec.subtitle) + '</p></div><span class="mock-note">' + icon("Info", 16) + "Proposta visual · Dados ilustrativos</span></div>";
  const sections = tabs(spec.tabs, spec.active);
  if (spec.variant === "chat") return header + sections + chat();
  const secondary = spec.secondary && spec.variant !== "forecast" ? table(spec.secondary) : "";
  const main = spec.variant === "forecast" ? forecast(spec) :
    '<div class="content-grid"><div class="stack">' + table(spec.table, spec.filters) +
    (spec.secondarySide ? "" : secondary) + '</div><div class="stack">' + detail(spec) +
    (spec.secondarySide ? secondary : "") + "</div></div>";
  return header + sections + metrics(spec.metrics) + main +
    (spec.note ? '<div class="footer-note">' + escape(spec.note) + "</div>" : "");
}
function folderName(spec) {
  return spec.code === "Fase 1" ? "Fase-1" : spec.code;
}
const screens = [...modules.slice(0, 3), ...stock, ...modules.slice(3), ...phaseOne];
if (new Set(screens.map(({ slug }) => slug)).size !== screens.length) throw new Error("Arquivo de tela repetido.");
const browser = await puppeteer.launch({
  executablePath: resolve(browserPath),
  headless: true,
  args: ["--disable-background-networking", "--disable-extensions", "--disable-gpu", "--no-first-run", "--no-sandbox"],
});
const failures = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (request.url().startsWith("data:") || request.url() === "about:blank") return request.continue();
    return request.abort();
  });
  for (const spec of screens) {
    const html = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      "<title>" + escape(spec.title) + "</title><style>" + styles + "</style><body>" + renderShell(spec.nav, body(spec)) + "</body></html>";
    await page.setContent(html, { waitUntil: "load" });
    const errors = await page.evaluate(async () => {
      await document.fonts.ready;
      const issues = [];
      for (const name of ["Baloo 2", "Nunito Sans"]) {
        if (![...document.fonts].some((face) => face.family === name && face.status === "loaded")) issues.push("Fonte: " + name);
      }
      const menu = document.querySelector('[data-sidebar="content"]');
      const active = menu?.querySelector('[data-active="true"]');
      if (!active) issues.push("Item ativo ausente");
      if (menu?.getBoundingClientRect().width < 215) issues.push("Menu estreito");
      if (active && active.getBoundingClientRect().bottom > menu.getBoundingClientRect().bottom) active.scrollIntoView({ block: "nearest" });
      const bottom = document.querySelector(".neia-a01").getBoundingClientRect().bottom;
      if (bottom > innerHeight + 1) issues.push("Conteúdo termina em " + Math.round(bottom) + " px");
      if ([...document.querySelectorAll(".table-wrap")].some((e) => e.scrollWidth > e.clientWidth + 1)) issues.push("Tabela excede a largura");
      if ([...document.images].some((e) => !e.complete || !e.naturalWidth)) issues.push("Imagem ausente");
      if (document.querySelectorAll("h1").length !== 1) issues.push("Título principal inválido");
      return issues;
    });
    const dest = join(outputDir, folderName(spec));
    mkdirSync(dest, { recursive: true });
    await page.screenshot({ path: join(dest, spec.slug + ".png"), captureBeyondViewport: false });
    if (errors.length) failures.push(spec.slug + ": " + errors.join(", "));
    console.log(spec.code + " " + spec.slug);
  }
} finally {
  await browser.close();
}
if (failures.length) throw new Error(failures.join("\n"));

const links = screens.map((spec, index) => ({
  code: spec.code, title: spec.title, path: "./v01/" + folderName(spec) + "/" + spec.slug + ".png", index: index + 1,
}));
writeFileSync(catalogPath, JSON.stringify(links, null, 2) + "\n");
const gallery = links.map((link) => ({ ...link, image: imgData(join(here, link.path), "image/png") }));
writeFileSync(join(here, "galeria.html"), read(join(here, "modelo-galeria.html"))
  .replace("__CATALOGO__", () => JSON.stringify(gallery).replace(/</g, "\\u003c")));
