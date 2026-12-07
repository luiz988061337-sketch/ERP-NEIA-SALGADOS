import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  CookingPot,
  Croissant,
  Flame,
  Layers,
  Link2,
  Package,
  Pencil,
  Pizza,
  Plus,
  Power,
  ShoppingBag,
  TriangleAlert,
  Wallet,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  BarraFiltrosE02,
  BuscaE02,
  CampoE02,
  DetalheCabecalhoE02,
  IndicadorE02,
  ListaInfoE02,
  PaginacaoE02,
  PainelE02,
  SecaoDetalheE02,
  SeloE02,
  SelectE02,
  VazioE02,
  usePaginacao,
} from "@/components/admin/e02-7-layout";
import { brl } from "@/lib/format";
import { categoriasSaboresEstoque } from "@/lib/catalogo-sabores-estoque";
import { REFRIGERANTES_PREPARADOS } from "@/lib/catalogo-comercial-preparado";
import {
  CATEGORIAS_COMBO_CADASTRO,
  comboAguardaLiberacao,
  temRefrigerantes,
  totalDaComposicao,
  validarComboCadastro,
  type ComboCadastro,
  type SaborParaCombo,
} from "@/lib/combo-cadastro";
import { PASSO_COMBO } from "@/lib/totals";
import type {
  CategoriaSaborEstoque,
} from "@/lib/catalogo-sabores-estoque";
import type { PrecosPorCategoria } from "@/lib/configuracao-comercial";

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

const ICONES_CATEGORIA = {
  fritos: Flame,
  "mini-pasteis": Croissant,
  assados: CookingPot,
  empadas: Package,
  "mini-pizzas": Pizza,
} as const;

function resumoFisico(total: number) {
  if (total > 0 && total % PASSO_COMBO === 0) {
    const combos = total / PASSO_COMBO;
    return `${total} salgados · ${combos} ${combos === 1 ? "combo" : "combos"} de ${PASSO_COMBO}`;
  }
  const faltantes = total === 0 ? PASSO_COMBO : (PASSO_COMBO - (total % PASSO_COMBO)) % PASSO_COMBO;
  return `${total} salgados · faltam ${faltantes} para o próximo combo`;
}

/** A gravação ocorre pela função recebida do chamador (banco ou prévia local). */
export function CadastroCombosAdmin({
  sabores,
  combos,
  precosMonteCombo,
  onSalvar,
  modo = "prontos",
}: {
  sabores: readonly SaborParaCombo[];
  combos: readonly ComboCadastro[];
  /** Preços da mesma fonte do catálogo comercial do chamador. */
  precosMonteCombo: PrecosPorCategoria;
  onSalvar: (combo: ComboCadastro) => void | Promise<void>;
  modo?: "monte" | "prontos";
}) {
  const [dados, setDados] = useState<ComboCadastro>(comboVazio(modo));
  const combosExibidos = combos.filter(
    (combo) => combo.composicao === (modo === "monte" ? "personalizada" : "fixa"),
  );
  const [filtroCategoria, setFiltroCategoria] = useState("todas");
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroPdv, setFiltroPdv] = useState("todos");
  const [filtroCardapio, setFiltroCardapio] = useState("todos");
  const [formAberto, setFormAberto] = useState(false);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const formularioRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!formAberto) return;
    // O formulário fica após a lista paginada: abrir também precisa torná-lo visível.
    formularioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [formAberto]);

  const categoriasComFiltro = useMemo(() => {
    const usadas = [...new Set(combosExibidos.map((combo) => combo.categoria))];
    return CATEGORIAS_COMBO_CADASTRO.filter(
      (categoria) => categoria !== "Variados" && usadas.includes(categoria),
    );
  }, [combosExibidos]);

  const nomesPorChave = useMemo(
    () => new Map(sabores.map((sabor) => [sabor.chave, sabor.nome])),
    [sabores],
  );

  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const combosFiltrados = combosExibidos.filter((combo) => {
    const compoe = Object.keys(combo.quantidades).some((chave) =>
      (nomesPorChave.get(chave) ?? chave).toLocaleLowerCase("pt-BR").includes(termo),
    );
    return (
      (modo === "monte" ||
        filtroCategoria === "todas" ||
        combo.categoria === filtroCategoria ||
        (filtroCategoria === "com_refrigerantes" && temRefrigerantes(combo))) &&
      (filtroStatus === "todos" ||
        (filtroStatus === "ativo" ? combo.disponivel : !combo.disponivel)) &&
      (filtroPdv === "todos" ||
        (filtroPdv === "sim" ? combo.disponivelPdv !== false : combo.disponivelPdv === false)) &&
      (filtroCardapio === "todos" ||
        (filtroCardapio === "sim"
          ? combo.disponivelCardapio !== false
          : combo.disponivelCardapio === false)) &&
      (!termo ||
        combo.nome.toLocaleLowerCase("pt-BR").includes(termo) ||
        combo.descricao.toLocaleLowerCase("pt-BR").includes(termo) ||
        compoe)
    );
  });
  const paginacao = usePaginacao(combosFiltrados, 10);

  const validacao = useMemo(() => validarComboCadastro(dados, sabores), [dados, sabores]);
  const personalizado = modo === "monte";
  const total = personalizado ? (dados.quantidadeTotal ?? 0) : totalDaComposicao(dados.quantidades);
  const categoriaAtual = CATEGORIA_ID[dados.categoria] ?? "";
  const configuracaoMonteCombo = useMemo(
    () => personalizado ? precosMonteCombo : ({} as PrecosPorCategoria),
    [personalizado, precosMonteCombo],
  );

  const ativos = combosExibidos.filter((combo) => combo.disponivel).length;
  const rascunhos = combosExibidos.length - ativos;
  const noCardapio = combosExibidos.filter(
    (combo) => combo.disponivel && combo.disponivelCardapio !== false,
  ).length;
  const categoriasConfiguradas = categoriasSaboresEstoque.filter(
    (categoria) => configuracaoMonteCombo[categoria.id] != null,
  ).length;
  const saboresHabilitados = combosExibidos.reduce(
    (totalSabores, combo) => totalSabores + (combo.saboresPermitidos?.length ?? 0),
    0,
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

  function abrirCategoria(categoriaId: CategoriaSaborEstoque, rotulo: string) {
    const configurado = configuracaoMonteCombo[categoriaId];
    const existente = combosExibidos.find((combo) => CATEGORIA_ID[combo.categoria] === categoriaId);
    setDados({
      ...comboVazio("monte"),
      id: existente?.id ?? "",
      nome: existente?.nome ?? "",
      categoria: existente?.categoria ?? rotulo,
      descricao: existente?.descricao ?? "",
      // Edição nunca substitui o preço já gravado; a referência canônica só preenche modelo novo.
      preco: existente?.preco ?? configurado ?? 0,
      saboresPermitidos: [...(existente?.saboresPermitidos ?? [])],
      quantidadeTotal: existente?.quantidadeTotal ?? PASSO_COMBO,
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

  async function confirmar() {
    setTentouSalvar(true);
    if (!validacao.ok) {
      setMensagem("Revise os erros antes de salvar o combo.");
      return;
    }
    const estavaAtivo = combosExibidos.some((combo) => combo.id === dados.id && combo.disponivel);
    const disponivel = dados.disponivel && estavaAtivo && validacao.podeAtivar;
    try {
      await onSalvar({ ...dados, id: dados.id || novoId(), disponivel });
      setFormAberto(false);
      setTentouSalvar(false);
      setMensagem(disponivel ? "Combo salvo." : "Combo salvo como indisponível.");
    } catch {
      setMensagem("O cadastro recusou a gravação do combo.");
    }
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    confirmar();
  }

  const categoriasMonte = categoriasSaboresEstoque.map((categoria) => {
    const existente = combosExibidos.find(
      (combo) => CATEGORIA_ID[combo.categoria] === categoria.id,
    );
    const rotulo = categoria.id === "empadas" ? "Mini Empadas" : categoria.nome;
    const configurado = configuracaoMonteCombo[categoria.id];
    const Icone = ICONES_CATEGORIA[categoria.id];
    return { categoria, existente, rotulo, configurado, Icone };
  });

  const resumoCombo = (
    <PainelE02
      icone={ClipboardList}
      titulo="Resumo do combo"
      descricao="Confira os detalhes e publique o combo quando estiver pronto."
    >
      {dados.nome || formAberto ? (
        <div className="e02-7-empilhado">
          <DetalheCabecalhoE02
            titulo={dados.nome || "Novo combo"}
            subtitulo={dados.descricao || "Sem descrição cadastrada"}
            avatar={<ShoppingBag size={30} aria-hidden />}
            selos={
              <>
                <SeloE02 tom="ouro">{dados.categoria}</SeloE02>
                <SeloE02 tom={dados.disponivel ? "verde" : "cinza"}>
                  {dados.disponivel ? "Pronto para ativar" : "Rascunho"}
                </SeloE02>
              </>
            }
          />
          <div className="e02-7-aviso e02-7-aviso-azul">
            <Layers size={18} aria-hidden />
            <div>
              1 unidade comercial = <b>50 salgados físicos</b>
            </div>
          </div>
          <SecaoDetalheE02
            icone={Link2}
            titulo={`Sabores incluídos (${dados.saboresPermitidos?.length ?? 0})`}
          >
            {(dados.saboresPermitidos?.length ?? 0) > 0 ? (
              <ul className="e02-7-info">
                {(dados.saboresPermitidos ?? []).map((chave) => (
                  <div key={chave}>
                    <dt>{nomesPorChave.get(chave) ?? chave}</dt>
                    <dd className="e02-7-verde">Liberado</dd>
                  </div>
                ))}
              </ul>
            ) : (
              <p className="e02-7-texto-apoio">
                Nenhum sabor liberado ainda. Selecione a categoria e marque os sabores permitidos.
              </p>
            )}
          </SecaoDetalheE02>
          <SecaoDetalheE02 icone={Wallet} titulo="Preço do combo (50 unidades)">
            <b className="e02-7-ouro" style={{ fontSize: 26 }}>
              {brl(dados.preco || 0)}
            </b>
          </SecaoDetalheE02>
          <SecaoDetalheE02 icone={Power} titulo="Exibição e disponibilidade">
            <div className="e02-7-opcoes">
              <label className="e02-7-opcao">
                <span>
                  <ShoppingBag size={16} aria-hidden /> Disponível no PDV
                </span>
                <Switch
                  aria-label="Disponível no PDV"
                  checked={dados.disponivelPdv !== false}
                  onCheckedChange={(valor) => setDados({ ...dados, disponivelPdv: valor })}
                />
              </label>
              <label className="e02-7-opcao">
                <span>
                  <ClipboardList size={16} aria-hidden /> Disponível no cardápio digital
                </span>
                <Switch
                  aria-label="Disponível no cardápio digital"
                  checked={dados.disponivelCardapio !== false}
                  onCheckedChange={(valor) => setDados({ ...dados, disponivelCardapio: valor })}
                />
              </label>
            </div>
          </SecaoDetalheE02>
          <div className="e02-7-form-acoes">
            <Button type="button" variant="outline" onClick={() => setFormAberto(false)}>
              Salvar rascunho
            </Button>
            <Button
              type="button"
              className="visual-v01-acao"
              disabled={!formAberto}
              title="A ativação inicial é feita no PDV, após conferir o estoque canônico."
              onClick={confirmar}
            >
              <CheckCircle2 size={16} aria-hidden /> Ativar no PDV
            </Button>
          </div>
          <p className="e02-7-texto-apoio">
            A gravação usa o contrato comercial do cadastro. A ativação inicial continua exigindo
            estoque canônico e não ocorre pela simples edição do modelo.
          </p>
        </div>
      ) : (
        <VazioE02>
          Escolha uma das cinco categorias oficiais em “Montar Combo por categoria” para começar.
        </VazioE02>
      )}
      {mensagem && (
        <p role="status" className="e02-7-texto-apoio">
          {mensagem}
        </p>
      )}
    </PainelE02>
  );

  if (modo === "monte") {
    return (
      <div className="e02-7-empilhado" data-testid="montar-combo-admin">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={Layers}
            rotulo="Categorias oficiais"
            valor={categoriasSaboresEstoque.length}
            detalhe="Base fixa do Monte seu Combo"
            tom="ouro"
          />
          <IndicadorE02
            icone={Wallet}
            rotulo="Preços configurados"
            valor={`${categoriasConfiguradas}/${categoriasSaboresEstoque.length}`}
            detalhe="Preço por porção de 50"
            tom="azul"
          />
          <IndicadorE02
            icone={ClipboardList}
            rotulo="Modelos cadastrados"
            valor={combosExibidos.length}
            detalhe="Configurações locais salvas"
            tom="verde"
          />
          <IndicadorE02
            icone={Link2}
            rotulo="Sabores habilitados"
            valor={saboresHabilitados}
            detalhe="Somente sabores oficiais"
            tom="cinza"
          />
        </div>

        <div className="e02-7-grade">
          <div className="e02-7-empilhado">
            <PainelE02
              icone={Layers}
              titulo="Montar Combo por categoria"
              descricao="Defina o combo (50 unidades) por categoria, configure os sabores e o preço de venda."
            >
              <div className="e02-7-categorias">
                {categoriasMonte.map(({ categoria, existente, rotulo, configurado, Icone }) => (
                  <article
                    key={categoria.id}
                    data-testid={`monte-categoria-${categoria.id}`}
                    data-ativa={dados.categoria === rotulo && formAberto ? "true" : undefined}
                    className="e02-7-categoria"
                  >
                    <span className="e02-7-categoria-icone">
                      <Icone size={30} aria-hidden />
                    </span>
                    <strong>{rotulo}</strong>
                    <small>
                      {configurado != null
                        ? `${brl(configurado)} / 50 un.`
                        : "Preço não configurado"}
                    </small>
                    <b className={existente ? "e02-7-verde" : "e02-7-suave"}>
                      {existente ? "Configurado" : "Pendente"}
                    </b>
                    <Button
                      type="button"
                      variant="outline"
                      className="e02-7-btn e02-7-btn-mini"
                      onClick={() => abrirCategoria(categoria.id, rotulo)}
                    >
                      <Pencil size={14} aria-hidden /> {existente ? "Editar" : "Configurar"}
                    </Button>
                  </article>
                ))}
              </div>
            </PainelE02>

            <PainelE02
              icone={ClipboardList}
              titulo="Modelos sugeridos"
              descricao="Combos personalizados já salvos no cadastro."
              acoes={
                !formAberto ? (
                  <Button type="button" variant="outline" onClick={abrirNovo}>
                    <Plus size={15} aria-hidden /> Novo modelo
                  </Button>
                ) : undefined
              }
            >
              {combosExibidos.length ? (
                <div className="e02-7-tabela-rolagem">
                  <table className="e02-7-tabela">
                    <thead>
                      <tr>
                        <th scope="col">Combo (modelo)</th>
                        <th scope="col">Categoria</th>
                        <th scope="col">Composição</th>
                        <th scope="col">Preço (50 un.)</th>
                        <th scope="col">Status</th>
                        <th scope="col">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {combosExibidos.map((combo) => {
                        const estado = validarComboCadastro(combo, sabores);
                        return (
                          <tr
                            key={combo.id}
                            data-selecionado={dados.id === combo.id ? "true" : undefined}
                          >
                            <td>
                              <div className="e02-7-nome">
                                <span className="e02-7-avatar">
                                  <ShoppingBag size={17} aria-hidden />
                                </span>
                                <div>
                                  <strong>{combo.nome}</strong>
                                  <small>
                                    {resumoFisico(combo.quantidadeTotal ?? PASSO_COMBO)}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td>{combo.categoria}</td>
                            <td>{combo.saboresPermitidos?.length ?? 0} sabores liberados</td>
                            <td className="num">{brl(combo.preco)}</td>
                            <td>
                              <SeloE02
                                tom={combo.disponivel ? "verde" : "cinza"}
                                icone={combo.disponivel ? CheckCircle2 : Pencil}
                              >
                                {combo.disponivel ? "Ativo" : "Rascunho"}
                              </SeloE02>
                              {!estado.ok && (
                                <small className="e02-7-vermelho" style={{ display: "block" }}>
                                  <TriangleAlert size={12} aria-hidden /> Composição incompleta
                                </small>
                              )}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="e02-7-icone-acao"
                                aria-label={`Editar ${combo.nome}`}
                                onClick={() => abrirEdicao(combo)}
                              >
                                <Pencil size={15} aria-hidden />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <VazioE02>Nenhum modelo personalizado salvo ainda.</VazioE02>
              )}
            </PainelE02>

            {formAberto && (
              <div ref={formularioRef} style={{ scrollMarginTop: 96 }} data-testid="formulario-montar-combo">
              <PainelE02
                icone={Pencil}
                titulo={dados.id ? `Editar ${dados.categoria}` : `Configurar ${dados.categoria}`}
                descricao="Personalizado por 50, sem quantidades fixas por sabor."
              >
                <form className="e02-7-form" onSubmit={salvar}>
                  <div className="e02-7-form-grade">
                    <label>
                      <span>Nome do combo</span>
                      <Input
                        aria-label="Nome do combo"
                        value={dados.nome}
                        onChange={(e) => setDados({ ...dados, nome: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>Categoria comercial</span>
                      <select
                        aria-label="Categoria comercial do combo"
                        value={dados.categoria}
                        onChange={(e) =>
                          setDados({ ...dados, categoria: e.target.value, saboresPermitidos: [] })
                        }
                      >
                        {CATEGORIAS_COMBO_CADASTRO.filter(
                          (categoria) => categoria !== "Variados",
                        ).map((categoria) => (
                          <option key={categoria}>{categoria}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Preço por combo de 50</span>
                      <Input
                        aria-label="Preço de venda do combo"
                        type="number"
                        min={0}
                        step="0.01"
                        value={dados.preco || ""}
                        onChange={(e) => setDados({ ...dados, preco: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      <span>Quantidade total física</span>
                      <Input
                        aria-label="Quantidade total do combo personalizado"
                        type="number"
                        min={PASSO_COMBO}
                        step={PASSO_COMBO}
                        value={dados.quantidadeTotal ?? PASSO_COMBO}
                        onChange={(e) =>
                          setDados({ ...dados, quantidadeTotal: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    <span>Descrição</span>
                    <Input
                      aria-label="Descrição do combo"
                      value={dados.descricao}
                      onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Fotografia (URL existente, opcional)</span>
                    <Input
                      aria-label="Fotografia do combo"
                      value={dados.imagemUrl ?? ""}
                      onChange={(e) => setDados({ ...dados, imagemUrl: e.target.value || null })}
                      placeholder="Nenhuma fotografia preparada"
                    />
                  </label>
                  <fieldset
                    className="e02-7-empilhado"
                    style={{ border: 0, padding: 0, margin: 0 }}
                  >
                    <legend className="e02-7-texto-apoio" style={{ fontWeight: 700 }}>
                      Sabores permitidos para escolha no PDV
                    </legend>
                    <p className="e02-7-texto-apoio">
                      Somente {dados.categoria}; não há quantidade fixa por sabor.
                    </p>
                    <div className="e02-7-categorias">
                      {sabores
                        .filter((sabor) => sabor.categoria === categoriaAtual)
                        .map((sabor) => (
                          <label
                            key={sabor.chave}
                            data-testid={`permitido-${sabor.chave}`}
                            className="e02-7-opcao"
                          >
                            <span>
                              <input
                                type="checkbox"
                                checked={(dados.saboresPermitidos ?? []).includes(sabor.chave)}
                                onChange={(e) =>
                                  alternarSaborPermitido(sabor.chave, e.target.checked)
                                }
                              />
                              <span>
                                <b style={{ display: "block" }}>{sabor.nome}</b>
                                <small className={sabor.produto_id ? "e02-7-verde" : "e02-7-ouro"}>
                                  {sabor.produto_id ? "Vínculo confirmado" : "Vínculo pendente"}
                                </small>
                              </span>
                            </span>
                          </label>
                        ))}
                    </div>
                  </fieldset>
                  <div
                    data-testid="totalizador-composicao"
                    className="e02-7-aviso e02-7-aviso-azul"
                  >
                    <Layers size={18} aria-hidden />
                    <div>
                      <b>Total: {resumoFisico(total)}</b> ·{" "}
                      {total > 0 && total % PASSO_COMBO === 0
                        ? "Múltiplo de 50 válido"
                        : `Deve fechar em múltiplo de ${PASSO_COMBO}`}
                    </div>
                  </div>
                  {(tentouSalvar || mensagem) && (
                    <div className="e02-7-empilhado" aria-live="polite">
                      {tentouSalvar &&
                        validacao.erros.map((erro) => (
                          <p key={erro} role="alert" className="e02-7-vermelho">
                            {erro}
                          </p>
                        ))}
                      {validacao.avisos.map((aviso) => (
                        <p key={aviso} role="status" className="e02-7-ouro">
                          <TriangleAlert size={14} aria-hidden /> {aviso}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="e02-7-form-acoes">
                    <Button type="submit" className="visual-v01-acao">
                      {dados.id ? "Salvar alterações" : "Salvar Montar Combo"}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setFormAberto(false)}>
                      Fechar
                    </Button>
                  </div>
                </form>
              </PainelE02>
              </div>
            )}
          </div>
          {resumoCombo}
        </div>
      </div>
    );
  }

  return (
    <div className="e02-7-empilhado" data-testid="combos-prontos-admin">
      <div className="e02-7-kpis">
        <IndicadorE02
          icone={ShoppingBag}
          rotulo="Combos prontos cadastrados"
          valor={combosExibidos.length}
          detalhe="Composição fixa e conferida"
          tom="ouro"
        />
        <IndicadorE02
          icone={CheckCircle2}
          rotulo="Ativos"
          valor={ativos}
          detalhe="Disponíveis para venda"
          tom="verde"
        />
        <IndicadorE02
          icone={Pencil}
          rotulo="Rascunhos"
          valor={rascunhos}
          detalhe="Aguardando ativação no PDV"
          tom="azul"
        />
        <IndicadorE02
          icone={XCircle}
          rotulo="Fora do cardápio"
          valor={combosExibidos.length - noCardapio}
          detalhe={`${noCardapio} publicados no cardápio`}
          tom="vermelho"
        />
      </div>

      <PainelE02
        icone={ShoppingBag}
        titulo={`Combos prontos (${combosExibidos.length})`}
        descricao="Combos Prontos de composição fixa, prontos para venda no PDV e no cardápio digital."
        acoes={
          <Button type="button" className="visual-v01-acao" onClick={abrirNovo}>
            <Plus size={16} aria-hidden /> Cadastrar combo pronto
          </Button>
        }
      >
        <div className="e02-7-empilhado">
          <BarraFiltrosE02>
            <BuscaE02
              valor={busca}
              onChange={setBusca}
              placeholder="Buscar combo, descrição ou sabor…"
              ariaLabel="Buscar combo pronto"
            />
            <CampoE02 rotulo="Categoria">
              <SelectE02
                aria-label="Filtrar combos prontos por categoria"
                value={filtroCategoria}
                onChange={(evento) => setFiltroCategoria(evento.target.value)}
              >
                <option value="todas">Todas as categorias</option>
                {categoriasComFiltro.map((categoria) => (
                  <option key={categoria}>{categoria}</option>
                ))}
                <option value="com_refrigerantes">Combos com Refrigerantes</option>
              </SelectE02>
            </CampoE02>
            <CampoE02 rotulo="Status">
              <SelectE02
                aria-label="Filtrar combos prontos por status"
                value={filtroStatus}
                onChange={(evento) => setFiltroStatus(evento.target.value)}
              >
                <option value="todos">Todos os status</option>
                <option value="ativo">Ativos</option>
                <option value="rascunho">Rascunhos</option>
              </SelectE02>
            </CampoE02>
            <CampoE02 rotulo="Visibilidade no PDV">
              <SelectE02
                aria-label="Filtrar combos prontos por PDV"
                value={filtroPdv}
                onChange={(evento) => setFiltroPdv(evento.target.value)}
              >
                <option value="todos">Todos</option>
                <option value="sim">Visível no PDV</option>
                <option value="nao">Oculto no PDV</option>
              </SelectE02>
            </CampoE02>
            <CampoE02 rotulo="Visibilidade no cardápio">
              <SelectE02
                aria-label="Filtrar combos prontos por cardápio"
                value={filtroCardapio}
                onChange={(evento) => setFiltroCardapio(evento.target.value)}
              >
                <option value="todos">Todos</option>
                <option value="sim">Visível no cardápio</option>
                <option value="nao">Oculto no cardápio</option>
              </SelectE02>
            </CampoE02>
          </BarraFiltrosE02>

          {paginacao.total ? (
            <>
              <div className="e02-7-tabela-rolagem">
                <table className="e02-7-tabela" style={{ minWidth: 980 }}>
                  <thead>
                    <tr>
                      <th scope="col">Combo</th>
                      <th scope="col">Categoria</th>
                      <th scope="col">Unidade comercial</th>
                      <th scope="col" className="num">
                        Preço
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col">PDV</th>
                      <th scope="col">Cardápio digital</th>
                      <th scope="col">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginacao.visiveis.map((combo) => {
                      const estado = validarComboCadastro(combo, sabores);
                      const precoUnico = combo.disponivel
                        ? estado.podeAtivar
                          ? "Ativo"
                          : "Indisponível"
                        : "Rascunho";
                      return (
                        <tr key={combo.id}>
                          <td>
                            <div className="e02-7-nome">
                              <span className="e02-7-avatar">
                                <ShoppingBag size={17} aria-hidden />
                              </span>
                              <div>
                                <strong>{combo.nome}</strong>
                                <small>{combo.descricao || "Sem descrição cadastrada"}</small>
                              </div>
                            </div>
                            {Object.keys(combo.quantidades).length > 0 && (
                              <details style={{ marginTop: 4 }}>
                                <summary
                                  className="e02-7-texto-apoio"
                                  style={{ cursor: "pointer" }}
                                >
                                  Composição ({Object.keys(combo.quantidades).length} sabores ·{" "}
                                  {totalDaComposicao(combo.quantidades)} físicos)
                                </summary>
                                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                                  {Object.entries(combo.quantidades)
                                    .filter(([, quantidade]) => quantidade > 0)
                                    .map(([chave, quantidade]) => (
                                      <li key={chave} className="e02-7-texto-apoio">
                                        {nomesPorChave.get(chave) ?? chave} ·{" "}
                                        <b>{quantidade} un.</b>
                                      </li>
                                    ))}
                                  {REFRIGERANTES_PREPARADOS.filter(
                                    ({ chaveLocal }) =>
                                      (combo.refrigerantes?.[chaveLocal] ?? 0) > 0,
                                  ).map(({ chaveLocal, nome }) => (
                                    <li key={chaveLocal} className="e02-7-texto-apoio">
                                      {nome} · <b>{combo.refrigerantes?.[chaveLocal]} garrafa(s)</b>
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </td>
                          <td>
                            <SeloE02 tom="cinza">{combo.categoria}</SeloE02>
                          </td>
                          <td className="e02-7-texto-apoio">
                            {estado.total} salgados{temRefrigerantes(combo) ? " + bebidas" : ""}
                          </td>
                          <td className="num">
                            <b>{brl(combo.preco)}</b>
                          </td>
                          <td>
                            <SeloE02
                              tom={
                                precoUnico === "Ativo"
                                  ? "verde"
                                  : precoUnico === "Indisponível"
                                    ? "vermelho"
                                    : "cinza"
                              }
                              icone={
                                precoUnico === "Ativo"
                                  ? CheckCircle2
                                  : precoUnico === "Indisponível"
                                    ? TriangleAlert
                                    : Pencil
                              }
                            >
                              {precoUnico === "Ativo"
                                ? "Ativo"
                                : precoUnico === "Indisponível"
                                  ? "Indisponível"
                                  : "Rascunho"}
                            </SeloE02>
                          </td>
                          <td>
                            <Switch
                              aria-label={`${combo.nome} visível no PDV`}
                              checked={combo.disponivelPdv !== false}
                              onCheckedChange={(valor) =>
                                onSalvar({ ...combo, disponivelPdv: valor })
                              }
                            />
                          </td>
                          <td>
                            <Switch
                              aria-label={`${combo.nome} visível no cardápio`}
                              checked={combo.disponivelCardapio !== false}
                              onCheckedChange={(valor) =>
                                onSalvar({ ...combo, disponivelCardapio: valor })
                              }
                            />
                          </td>
                          <td>
                            <div className="e02-7-acoes">
                              <Button
                                type="button"
                                variant="outline"
                                className="e02-7-btn e02-7-btn-mini"
                                onClick={() => abrirEdicao(combo)}
                              >
                                <Pencil size={14} aria-hidden /> Editar
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                className="e02-7-btn e02-7-btn-mini"
                                disabled={!combo.disponivel}
                                title={
                                  !combo.disponivel
                                    ? "Ative no PDV após confirmar o estoque canônico"
                                    : undefined
                                }
                                onClick={() =>
                                  onSalvar({ ...combo, disponivel: !combo.disponivel })
                                }
                              >
                                <Power size={14} aria-hidden />{" "}
                                {combo.disponivel ? "Desativar" : "Ativar no PDV"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginacaoE02
                total={paginacao.total}
                inicio={paginacao.inicio}
                quantidade={paginacao.visiveis.length}
                porPagina={paginacao.porPagina}
                setPorPagina={paginacao.setPorPagina}
                pagina={paginacao.pagina}
                paginas={paginacao.paginas}
                setPagina={paginacao.setPagina}
                rotulo="combos encontrados"
              />
            </>
          ) : (
            <VazioE02>Nenhum combo pronto corresponde aos filtros selecionados.</VazioE02>
          )}
        </div>
      </PainelE02>

      {formAberto && (
        <div ref={formularioRef} style={{ scrollMarginTop: 96 }} data-testid="formulario-combo-pronto">
        <PainelE02
          icone={Pencil}
          titulo={dados.id ? `Editar ${dados.nome}` : "Cadastrar combo pronto"}
          descricao="Cada componente tem quantidade física fechada. O kit não possui estoque independente."
        >
          <form className="e02-7-form" onSubmit={salvar}>
            <div className="e02-7-form-grade">
              <label>
                <span>Nome do combo</span>
                <Input
                  aria-label="Nome do combo"
                  value={dados.nome}
                  onChange={(e) => setDados({ ...dados, nome: e.target.value })}
                />
              </label>
              <label>
                <span>Categoria comercial</span>
                <select
                  aria-label="Categoria comercial do combo"
                  value={dados.categoria}
                  onChange={(e) => setDados({ ...dados, categoria: e.target.value })}
                >
                  {CATEGORIAS_COMBO_CADASTRO.map((categoria) => (
                    <option key={categoria}>{categoria}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Preço do combo</span>
                <Input
                  aria-label="Preço de venda do combo"
                  type="number"
                  min={0}
                  step="0.01"
                  value={dados.preco || ""}
                  onChange={(e) => setDados({ ...dados, preco: Number(e.target.value) })}
                />
              </label>
              <div className="e02-7-campo">
                <span>Formato comercial</span>
                <p className="e02-7-opcao">
                  {personalizado
                    ? "Personalizado por 50, sem quantidades fixas"
                    : "Composição fixa por sabor"}
                </p>
              </div>
              <label>
                <span>Desconto opcional (R$)</span>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={dados.descontoCentavos == null ? "" : dados.descontoCentavos / 100}
                  onChange={(e) =>
                    setDados({
                      ...dados,
                      descontoCentavos:
                        e.target.value === "" ? null : Math.round(Number(e.target.value) * 100),
                    })
                  }
                />
              </label>
            </div>
            <label>
              <span>Descrição</span>
              <Input
                aria-label="Descrição do combo"
                value={dados.descricao}
                onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
              />
            </label>
            <label>
              <span>Fotografia (URL existente, opcional)</span>
              <Input
                aria-label="Fotografia do combo"
                value={dados.imagemUrl ?? ""}
                onChange={(e) => setDados({ ...dados, imagemUrl: e.target.value || null })}
                placeholder="Nenhuma fotografia preparada"
              />
            </label>
            <div className="e02-7-opcoes">
              <label className="e02-7-opcao">
                <span>
                  <ShoppingBag size={16} aria-hidden /> Disponível no PDV
                </span>
                <Switch
                  aria-label="Disponível no PDV"
                  checked={dados.disponivelPdv !== false}
                  onCheckedChange={(valor) => setDados({ ...dados, disponivelPdv: valor })}
                />
              </label>
              <label className="e02-7-opcao">
                <span>
                  <ClipboardList size={16} aria-hidden /> Disponível no cardápio digital
                </span>
                <Switch
                  aria-label="Disponível no cardápio digital"
                  checked={dados.disponivelCardapio !== false}
                  onCheckedChange={(valor) => setDados({ ...dados, disponivelCardapio: valor })}
                />
              </label>
              <label className="e02-7-opcao">
                <span>
                  <Power size={16} aria-hidden /> Ativar após salvar
                </span>
                <input
                  type="checkbox"
                  aria-label="Disponibilidade comercial"
                  checked={dados.disponivel && !comboAguardaLiberacao(dados)}
                  disabled={comboAguardaLiberacao(dados)}
                  onChange={(e) => setDados({ ...dados, disponivel: e.target.checked })}
                />
              </label>
            </div>

            <fieldset className="e02-7-empilhado" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="e02-7-texto-apoio" style={{ fontWeight: 700 }}>
                Componentes e quantidades físicas
              </legend>
              <p className="e02-7-texto-apoio">
                Cada sabor tem quantidade fechada. Kits Variados preservam a exceção fixa aprovada.
              </p>
              {categoriasSaboresEstoque.map((categoria) => (
                <section key={categoria.id} className="e02-7-detalhe-secao">
                  <header>
                    <h4>
                      <Layers size={15} aria-hidden />
                      {categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}
                    </h4>
                  </header>
                  <div className="e02-7-form-grade">
                    {sabores
                      .filter((sabor) => sabor.categoria === categoria.id)
                      .map((sabor) => (
                        <label
                          key={sabor.chave}
                          data-testid={`sabor-${sabor.chave}`}
                          className="e02-7-opcao"
                        >
                          <span>
                            <span>
                              <b style={{ display: "block" }}>{sabor.nome}</b>
                              <small className={sabor.produto_id ? "e02-7-verde" : "e02-7-ouro"}>
                                {sabor.produto_id ? "Vínculo confirmado" : "Vínculo pendente"}
                              </small>
                            </span>
                          </span>
                          <input
                            aria-label={`Quantidade de ${sabor.nome}`}
                            type="number"
                            min={0}
                            step={1}
                            style={{ width: 82, minHeight: 34 }}
                            value={dados.quantidades[sabor.chave] ?? 0}
                            onChange={(e) => alterarQuantidade(sabor.chave, e.target.value)}
                          />
                        </label>
                      ))}
                  </div>
                </section>
              ))}
            </fieldset>

            <fieldset className="e02-7-detalhe-secao">
              <legend>Refrigerantes por garrafa</legend>
              <div className="e02-7-form-grade">
                {REFRIGERANTES_PREPARADOS.map(({ chaveLocal, nome }) => (
                  <label key={chaveLocal}>
                    <span>{nome}</span>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={dados.refrigerantes?.[chaveLocal] ?? 0}
                      onChange={(e) =>
                        setDados({
                          ...dados,
                          refrigerantes: {
                            ...dados.refrigerantes,
                            [chaveLocal]: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </fieldset>

            <div data-testid="totalizador-composicao" className="e02-7-aviso e02-7-aviso-azul">
              <Layers size={18} aria-hidden />
              <div>
                <b>Total: {resumoFisico(total)}</b> ·{" "}
                {total > 0 && total % PASSO_COMBO === 0
                  ? "Múltiplo de 50 válido"
                  : `Deve fechar em múltiplo de ${PASSO_COMBO}`}
              </div>
            </div>

            {(tentouSalvar || mensagem) && (
              <div className="e02-7-empilhado" aria-live="polite">
                {tentouSalvar &&
                  validacao.erros.map((erro) => (
                    <p key={erro} role="alert" className="e02-7-vermelho">
                      {erro}
                    </p>
                  ))}
                {validacao.avisos.map((aviso) => (
                  <p key={aviso} role="status" className="e02-7-ouro">
                    <TriangleAlert size={14} aria-hidden /> {aviso}
                  </p>
                ))}
              </div>
            )}

            <div className="e02-7-form-acoes">
              <Button type="submit" className="visual-v01-acao">
                {dados.id ? "Salvar alterações" : "Cadastrar combo pronto"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setFormAberto(false)}>
                Fechar
              </Button>
              <span className="e02-7-texto-apoio">
                A gravação usa o contrato comercial do cadastro; a ativação exige estoque canônico.
              </span>
            </div>
          </form>
        </PainelE02>
        </div>
      )}
    </div>
  );
}
