import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Link2, Pencil, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PainelVisual } from "@/components/admin/visual-v01";
import { categoriasSaboresEstoque } from "@/lib/catalogo-sabores-estoque";
import {
  CATEGORIAS_COMBO_CADASTRO,
  totalDaComposicao,
  validarComboCadastro,
  type ComboCadastro,
  type SaborParaCombo,
} from "@/lib/combo-cadastro";
import { PASSO_COMBO } from "@/lib/totals";
import {
  carregarConfiguracaoModalidades,
  salvarConfiguracaoModalidades,
} from "@/lib/configuracao-comercial";
import type { CategoriaSaborEstoque } from "@/lib/catalogo-sabores-estoque";

function novoId() {
  return globalThis.crypto?.randomUUID?.() ?? `combo-${Date.now()}`;
}

function comboVazio(modo: "monte" | "prontos"): ComboCadastro {
  return {
    id: "",
    nome: "",
    categoria: "Fritos",
    descricao: "",
    imagemUrl: null,
    preco: 0,
    disponivel: false,
    disponivelPdv: true,
    disponivelCardapio: true,
    composicao: modo === "monte" ? "personalizada" : "fixa",
    quantidades: {},
    quantidadeTotal: PASSO_COMBO,
    saboresPermitidos: [],
  };
}

const CATEGORIA_ID: Record<string, string> = {
  Fritos: "fritos",
  "Mini Pastéis": "mini-pasteis",
  Assados: "assados",
  Empadas: "empadas",
  "Mini Empadas": "empadas",
  "Mini Pizzas": "mini-pizzas",
};

function resumoFisico(total: number) {
  if (total > 0 && total % PASSO_COMBO === 0) {
    const combos = total / PASSO_COMBO;
    return `${total} salgados · ${combos} ${combos === 1 ? "combo" : "combos"} de ${PASSO_COMBO}`;
  }
  const faltantes = total === 0 ? PASSO_COMBO : (PASSO_COMBO - (total % PASSO_COMBO)) % PASSO_COMBO;
  return `${total} salgados · faltam ${faltantes} para o próximo combo`;
}

/** Cadastro local: nenhuma gravação remota ou migration é executada aqui. */
export function CadastroCombosAdmin({
  sabores,
  combos,
  onSalvar,
  modo = "prontos",
}: {
  sabores: readonly SaborParaCombo[];
  combos: readonly ComboCadastro[];
  onSalvar: (combo: ComboCadastro) => void;
  modo?: "monte" | "prontos";
}) {
  const [dados, setDados] = useState<ComboCadastro>(comboVazio(modo));
  const combosExibidos = combos.filter((combo) => combo.composicao === (modo === "monte" ? "personalizada" : "fixa"));
  const [filtroCategoria, setFiltroCategoria] = useState("todas");
  const [formAberto, setFormAberto] = useState(false);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [mensagem, setMensagem] = useState("");

  const categoriasComFiltro = useMemo(() => {
    const usadas = [...new Set(combosExibidos.map((combo) => combo.categoria))];
    return CATEGORIAS_COMBO_CADASTRO.filter(
      (categoria) => categoria !== "Variados" && usadas.includes(categoria),
    );
  }, [combosExibidos]);
  const combosFiltrados =
    modo === "prontos" && filtroCategoria !== "todas"
      ? combosExibidos.filter((combo) => combo.categoria === filtroCategoria)
      : combosExibidos;

  const validacao = useMemo(() => validarComboCadastro(dados, sabores), [dados, sabores]);
  const personalizado = modo === "monte";
  const total = personalizado ? (dados.quantidadeTotal ?? 0) : totalDaComposicao(dados.quantidades);
  const categoriaAtual = CATEGORIA_ID[dados.categoria] ?? "";
  const configuracaoMonteCombo = useMemo(
    () => (personalizado ? carregarConfiguracaoModalidades().monteCombo : ({} as Record<string, number | null>)),
    [personalizado],
  );

  function abrirNovo() {
    setDados(comboVazio(modo));
    setFormAberto(true);
    setTentouSalvar(false);
    setMensagem("");
  }

  function abrirEdicao(combo: ComboCadastro) {
    setDados({
      ...combo,
      quantidades: { ...combo.quantidades },
      quantidadeTotal: combo.quantidadeTotal ?? totalDaComposicao(combo.quantidades),
      saboresPermitidos: [...(combo.saboresPermitidos ?? [])],
    });
    setFormAberto(true);
    setTentouSalvar(false);
    setMensagem("");
  }

  function alterarQuantidade(chave: string, valor: string) {
    const quantidade = Number(valor);
    setDados((atual) => ({
      ...atual,
      quantidades: {
        ...atual.quantidades,
        [chave]: Number.isSafeInteger(quantidade) && quantidade > 0 ? quantidade : 0,
      },
    }));
    setMensagem("");
  }

  function alternarSaborPermitido(chave: string, permitido: boolean) {
    setDados((atual) => ({
      ...atual,
      saboresPermitidos: permitido
        ? [...new Set([...(atual.saboresPermitidos ?? []), chave])]
        : (atual.saboresPermitidos ?? []).filter((item) => item !== chave),
    }));
    setMensagem("");
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setTentouSalvar(true);
    if (!validacao.ok) {
      setMensagem("Revise os erros antes de salvar o combo.");
      return;
    }
    // O Admin edita rascunhos e desativa combos. A ativação inicial ocorre no
    // PDV, que também comprova estoque canônico de todos os componentes.
    const estavaAtivo = combosExibidos.some((combo) => combo.id === dados.id && combo.disponivel);
    const disponivel = dados.disponivel && estavaAtivo && validacao.podeAtivar ? true : false;
    onSalvar({ ...dados, id: dados.id || novoId(), disponivel });
    if (modo === "monte") {
      const categoria = CATEGORIA_ID[dados.categoria] as CategoriaSaborEstoque;
      const configuracao = carregarConfiguracaoModalidades();
      salvarConfiguracaoModalidades({
        ...configuracao,
        monteCombo: { ...configuracao.monteCombo, [categoria]: dados.preco },
      });
    }
    setFormAberto(false);
    setTentouSalvar(false);
    setMensagem(
      disponivel
        ? "Combo salvo e ativado localmente. A persistência canônica ainda depende de autorização."
        : dados.disponivel
          ? "Combo salvo como indisponível: confirme todos os vínculos antes de ativar."
          : "Rascunho salvo localmente. Nenhum dado foi gravado no banco.",
    );
  }

  return (
    <PainelVisual icone={ClipboardList} titulo={modo === "monte" ? "Montar Combo por categoria" : "Combos Prontos de composição fixa"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {modo === "monte"
            ? "Configure sabores participantes, disponibilidade e preço por 50, sem quantidades fixas por sabor."
            : "Cada kit tem componentes e quantidades físicas fechadas. Não há estoque independente."}
        </p>
        {!formAberto && (
          <Button type="button" className="visual-v01-acao" onClick={abrirNovo}>
            <Plus size={16} aria-hidden /> {modo === "monte" ? "Configurar Montar Combo" : "Cadastrar combo pronto"}
          </Button>
        )}
      </div>

      <div className="visual-v01-cards">
        <div className="visual-v01-card">
          <p className="visual-v01-titulo">
            <Link2 size={17} aria-hidden /> Sabores oficiais
          </p>
          <b className="visual-v01-valor">{sabores.length}</b>
        </div>
        <div className="visual-v01-card">
          <p className="visual-v01-titulo">
            <CheckCircle2 size={17} aria-hidden /> Vínculos confirmados
          </p>
          <b className="visual-v01-valor">{sabores.filter((s) => !!s.produto_id).length}</b>
        </div>
        <div className="visual-v01-card">
          <p className="visual-v01-titulo">
            <ClipboardList size={17} aria-hidden /> Combos locais
          </p>
          <b className="visual-v01-valor">{combosExibidos.length}</b>
        </div>
      </div>

      {modo === "prontos" && categoriasComFiltro.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Categoria:</span>
          <select
            aria-label="Filtrar combos prontos por categoria"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={filtroCategoria}
            onChange={(evento) => setFiltroCategoria(evento.target.value)}
          >
            <option value="todas">Todas as categorias</option>
            {categoriasComFiltro.map((categoria) => (
              <option key={categoria}>{categoria}</option>
            ))}
          </select>
          <span className="text-muted-foreground">
            {combosFiltrados.length} de {combosExibidos.length}
          </span>
        </label>
      )}

      {modo === "monte" && !formAberto && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Categorias oficiais para configurar</p>
          <p className="text-xs text-muted-foreground">
            Cada categoria já existe no catálogo oficial. Configure o preço por 50 e os sabores
            participantes sem criar uma estrutura duplicada.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {categoriasSaboresEstoque.map((categoria) => {
              const configurado = configuracaoMonteCombo[categoria.id];
              const rotulo = categoria.id === "empadas" ? "Mini Empadas" : categoria.nome;
              const existente = combosExibidos.find(
                (combo) => CATEGORIA_ID[combo.categoria] === categoria.id,
              );
              return (
                <div
                  key={categoria.id}
                  data-testid={`monte-categoria-${categoria.id}`}
                  className="rounded-md border border-border/60 bg-background/40 p-3"
                >
                  <p className="text-sm font-semibold">{rotulo}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {configurado != null
                      ? `Preço por 50: ${configurado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
                      : "Preço por 50 não configurado"}
                  </p>
                  <p className="mt-1 text-xs">
                    <span className={existente ? "text-emerald-600" : "text-amber-600"}>
                      {existente ? "Configuração existente" : "Ainda não configurada"}
                    </span>
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2 w-full"
                    onClick={() => {
                      setDados({
                        ...comboVazio("monte"),
                        id: existente?.id ?? "",
                        nome: existente?.nome ?? "",
                        categoria: existente?.categoria ?? rotulo,
                        descricao: existente?.descricao ?? "",
                        preco: configurado ?? existente?.preco ?? 0,
                        saboresPermitidos: [...(existente?.saboresPermitidos ?? [])],
                        quantidadeTotal: existente?.quantidadeTotal ?? PASSO_COMBO,
                      });
                      setFormAberto(true);
                      setTentouSalvar(false);
                      setMensagem("");
                    }}
                  >
                    {existente ? "Editar" : "Configurar"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {combosFiltrados.length > 0 && (
        <div className="space-y-2">
          {combosFiltrados.map((combo) => {
            const estadoValidacao = validarComboCadastro(combo, sabores);
            const status = combo.disponivel
              ? estadoValidacao.podeAtivar
                ? "Ativo"
                : "Indisponível"
              : "Rascunho";
            const totalCombo =
              combo.composicao === "personalizada"
                ? (combo.quantidadeTotal ?? totalDaComposicao(combo.quantidades))
                : totalDaComposicao(combo.quantidades);
            const nomesPorChave = new Map(sabores.map((sabor) => [sabor.chave, sabor.nome]));
            return (
              <div
                key={combo.id}
                className="rounded-md border border-border/60 bg-background/40 px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">
                    <b>{combo.nome}</b> · {combo.categoria} · {resumoFisico(totalCombo)} ·{" "}
                    {combo.preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                    <small
                      className={`ml-2 font-semibold ${status === "Ativo" ? "text-emerald-600" : status === "Rascunho" ? "text-muted-foreground" : "text-amber-600"}`}
                    >
                      {status}
                    </small>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={() => abrirEdicao(combo)}>
                      <Pencil size={15} aria-hidden /> Editar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!combo.disponivel}
                      title={!combo.disponivel ? "Ative no PDV após confirmar o estoque canônico" : undefined}
                      onClick={() => onSalvar({ ...combo, disponivel: !combo.disponivel })}
                    >
                      {combo.disponivel ? "Desativar" : "Ativar no PDV"}
                    </Button>
                  </div>
                </div>
                {combo.composicao === "fixa" && Object.keys(combo.quantidades).length > 0 && (
                  <details className="mt-2 rounded border border-border/50 px-2 py-1 text-xs">
                    <summary className="cursor-pointer font-semibold">
                      Composição ({Object.keys(combo.quantidades).length} sabores ·{" "}
                      {totalDaComposicao(combo.quantidades)} físicos)
                    </summary>
                    <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                      {Object.entries(combo.quantidades)
                        .filter(([, quantidade]) => quantidade > 0)
                        .map(([chave, quantidade]) => (
                          <li key={chave} className="flex justify-between gap-2">
                            <span>{nomesPorChave.get(chave) ?? chave}</span>
                            <b>{quantidade} un.</b>
                          </li>
                        ))}
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formAberto && (
        <form
          className="space-y-4 rounded-md border border-border/60 bg-background/30 p-3"
          onSubmit={salvar}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1">
              <span className="text-sm font-semibold">Nome do combo</span>
              <Input
                aria-label="Nome do combo"
                value={dados.nome}
                onChange={(e) => setDados({ ...dados, nome: e.target.value })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-semibold">Categoria comercial</span>
              <select
                aria-label="Categoria comercial do combo"
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={dados.categoria}
                onChange={(e) =>
                  setDados({
                    ...dados,
                    categoria: e.target.value,
                    ...(personalizado ? { saboresPermitidos: [] } : {}),
                  })
                }
              >
                {CATEGORIAS_COMBO_CADASTRO.filter(
                  (categoria) => !personalizado || categoria !== "Variados",
                ).map((categoria) => (
                  <option key={categoria}>{categoria}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">Descrição</span>
            <Input
              aria-label="Descrição do combo"
              value={dados.descricao}
              onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">Fotografia (URL existente, opcional)</span>
            <Input
              aria-label="Fotografia do combo"
              value={dados.imagemUrl ?? ""}
              onChange={(e) => setDados({ ...dados, imagemUrl: e.target.value || null })}
              placeholder="Nenhuma fotografia preparada"
            />
          </label>

          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1">
              <span className="text-sm font-semibold">
                {personalizado ? "Preço por combo de 50" : "Preço do combo"}
              </span>
              <Input
                aria-label="Preço de venda do combo"
                type="number"
                min={0}
                step="0.01"
                value={dados.preco || ""}
                onChange={(e) => setDados({ ...dados, preco: Number(e.target.value) })}
              />
            </label>
            <div className="space-y-1">
              <span className="text-sm font-semibold">Formato comercial</span>
              <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm">
                {personalizado ? "Personalizado por 50, sem quantidades fixas" : "Composição fixa por sabor"}
              </p>
            </div>
            <label className="flex items-end gap-2 pb-2">
              <input
                type="checkbox"
                aria-label="Disponibilidade comercial"
                checked={dados.disponivel}
                onChange={(e) => setDados({ ...dados, disponivel: e.target.checked })}
              />
              <span className="text-sm font-semibold">Ativar após salvar</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={dados.disponivelPdv !== false} onChange={(e) => setDados({ ...dados, disponivelPdv: e.target.checked })} /> Disponível no PDV</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={dados.disponivelCardapio !== false} onChange={(e) => setDados({ ...dados, disponivelCardapio: e.target.checked })} /> Disponível no cardápio digital</label>
          </div>

          {personalizado ? (
            <div className="space-y-3 rounded-md border border-border/60 p-3">
              <div>
                <p className="text-sm font-semibold">Sabores permitidos para escolha no PDV</p>
                <p className="text-xs text-muted-foreground">
                  Somente {dados.categoria}; não há quantidade fixa por sabor.
                </p>
              </div>
              <label className="block max-w-xs space-y-1">
                <span className="text-sm font-semibold">Quantidade total física</span>
                <Input
                  aria-label="Quantidade total do combo personalizado"
                  type="number"
                  min={PASSO_COMBO}
                  step={PASSO_COMBO}
                  value={dados.quantidadeTotal ?? PASSO_COMBO}
                  onChange={(e) => setDados({ ...dados, quantidadeTotal: Number(e.target.value) })}
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {sabores
                  .filter((sabor) => sabor.categoria === categoriaAtual)
                  .map((sabor) => (
                    <label
                      key={sabor.chave}
                      data-testid={`permitido-${sabor.chave}`}
                      className="flex items-center gap-2 rounded-md border border-border/50 px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={(dados.saboresPermitidos ?? []).includes(sabor.chave)}
                        onChange={(e) => alternarSaborPermitido(sabor.chave, e.target.checked)}
                      />
                      <span>
                        <b className="block">{sabor.nome}</b>
                        <small className={sabor.produto_id ? "text-emerald-600" : "text-amber-600"}>
                          {sabor.produto_id ? "Vínculo confirmado" : "Vínculo pendente"}
                        </small>
                      </span>
                    </label>
                  ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold">Componentes e quantidades físicas</p>
                <p className="text-xs text-muted-foreground">
                  Cada sabor tem quantidade fechada. Kits Variados preservam a exceção fixa
                  aprovada.
                </p>
              </div>
              {categoriasSaboresEstoque.map((categoria) => (
                <fieldset key={categoria.id} className="space-y-2">
                  <legend className="text-sm font-semibold">
                    {categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {sabores
                      .filter((sabor) => sabor.categoria === categoria.id)
                      .map((sabor) => (
                        <label
                          key={sabor.chave}
                          data-testid={`sabor-${sabor.chave}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-border/50 px-2 py-1"
                        >
                          <span className="text-xs">
                            <b className="block">{sabor.nome}</b>
                            <small
                              className={sabor.produto_id ? "text-emerald-600" : "text-amber-600"}
                            >
                              {sabor.produto_id ? "Vínculo confirmado" : "Vínculo pendente"}
                            </small>
                          </span>
                          <input
                            aria-label={`Quantidade de ${sabor.nome}`}
                            type="number"
                            min={0}
                            step={1}
                            className="h-8 w-20 rounded-md border border-input bg-background px-2 text-sm"
                            value={dados.quantidades[sabor.chave] ?? 0}
                            onChange={(e) => alterarQuantidade(sabor.chave, e.target.value)}
                          />
                        </label>
                      ))}
                  </div>
                </fieldset>
              ))}
            </div>
          )}

          <div
            data-testid="totalizador-composicao"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm"
          >
            <b>Total: {resumoFisico(total)}</b>
            <span
              className={
                total > 0 && total % PASSO_COMBO === 0 ? "text-emerald-600" : "text-amber-600"
              }
            >
              {total > 0 && total % PASSO_COMBO === 0
                ? "Múltiplo de 50 válido"
                : `Deve fechar em múltiplo de ${PASSO_COMBO}`}
            </span>
          </div>

          {(tentouSalvar || mensagem) && (
            <div className="space-y-1" aria-live="polite">
              {tentouSalvar &&
                validacao.erros.map((erro) => (
                  <p key={erro} role="alert" className="text-sm text-red-600">
                    {erro}
                  </p>
                ))}
              {validacao.avisos.map((aviso) => (
                <p
                  key={aviso}
                  role="status"
                  className="flex items-center gap-1 text-sm text-amber-600"
                >
                  <TriangleAlert size={14} aria-hidden /> {aviso}
                </p>
              ))}
              {mensagem && (
                <p role="status" className="text-sm">
                  {mensagem}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="visual-v01-acao">
              {dados.id ? "Salvar alterações" : modo === "monte" ? "Salvar Montar Combo" : "Cadastrar combo pronto"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setFormAberto(false)}>
              Fechar
            </Button>
            <span className="self-center text-xs text-muted-foreground">
              Persistência canônica bloqueada até autorização de migration e contrato.
            </span>
          </div>
        </form>
      )}
    </PainelVisual>
  );
}
