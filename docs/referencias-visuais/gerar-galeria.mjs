import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(join(here, "catalogo.json"), "utf8"));
const order = [19, 21, 20, 22, 23, 25, 24, 26, 27, 28];
const priority = order.map(index => catalog.find(item => item.index === index));
const others = catalog.filter(item => !item.priority);
const screens = [...priority, ...others];
if (screens.length !== 28 || new Set(screens.map(item => item.id)).size !== 28 ||
    screens.some(item => !item.approval || !item.approvedOn || !item.version)) {
  throw new Error("O catálogo v01 deve conter as 28 referências aprovadas com identificadores únicos.");
}

const gallery = screens.map(item => {
  const png = readFileSync(join(here, item.path));
  return { ...item, image: "data:image/png;base64," + png.toString("base64") };
});
const template = readFileSync(join(here, "modelo-galeria.html"), "utf8");
writeFileSync(join(here, "galeria.html"),
  template.replace("__CATALOGO__", () => JSON.stringify(gallery).replace(/</g, "\\u003c")));

const lines = [
  "# Índice das propostas visuais do ERP Néia Salgados",
  "",
  "**28 referências aprovadas visualmente pelo proprietário em 28/11/2026** · v01 · base \`62e9660\`.",
  "",
  "[Galeria offline](galeria.html) · [Checkpoint de aprovação](checkpoint.md)",
  "",
];
for (const [name, items] of [["Financeiro, Caixa, PDV, Atendente e Pedidos", priority], ["Demais módulos", others]]) {
  lines.push("## " + name, "",
    "| ID | Módulo | Proposta | Versão | Aprovação visual | Data | Imagem original |",
    "| --- | --- | --- | --- | --- | --- | --- |");
  for (const item of items) {
    lines.push("| " + item.id + " | " + item.module + " | [" + item.title + "](galeria.html#" +
      item.id + ") | " + item.version + " | " + item.approval + " | " + item.approvedOn +
      " | [PNG](" + item.path.slice(2) + ") |");
  }
  lines.push("");
}
lines.push("**F1-03 — Fechamento e conferência.** " + catalog.find(item => item.id === "F1-03").approvalNote, "");
writeFileSync(join(here, "indice-propostas.md"), lines.join("\n"));
