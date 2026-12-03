import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CookingPot,
  Croissant,
  Eye,
  Flame,
  Layers,
  LockKeyhole,
  Package,
  Pizza,
  TriangleAlert,
} from "lucide-react";
import {
  BuscaE02,
  CampoE02,
  IndicadorE02,
  MiniIndicadorE02,
  PainelE02,
  SeloE02,
  SelectE02,
  VazioE02,
} from "@/components/admin/e02-7-layout";
import {
  categoriasSaboresEstoque,
  normalizarNomeSabor,
  type CategoriaSaborEstoque,
} from "@/lib/catalogo-sabores-estoque";
import { lerSituacaoSalgado, situacoesSalgados } from "@/lib/situacao-salgados";

const icones = {
  fritos: Flame,
  "mini-pasteis": Croissant,
  assados: CookingPot,
  empadas: Package,
  "mini-pizzas": Pizza,
};
const numero = new Intl.NumberFormat("pt-BR");

export function formatarQuantidade(valor: number | null) {
  return valor === null ? "—" : numero.format(valor);
}

export function FotoSabor({ imagem }: { imagem: string | null }) {
  const [falha, setFalha] = useState<string>();
  return (
    <span className="est-sabor-foto e02-7-avatar">
      {imagem && falha !== imagem ? (
        <img src={imagem} alt="" loading="lazy" onError={() => setFalha(imagem)} />
      ) : (
        <Package size={18} role="img" aria-label="Foto indisponível" />
      )}
    </span>
  );
}

type LinhaSabor = {
  chave: string;
  nome: string;
  imagem: string | null;
  produto: { id: string; ativo: boolean } | undefined;
  situacao: ReturnType<typeof lerSituacaoSalgado>;
};
type AcoesSabor = {
  onVer: (chave: string) => void;
  onHistorico: (id: string) => void;
  onInventario: (id: string) => void;
};

function TabelaSabores({ linhas, onVer }: { linhas: LinhaSabor[] } & AcoesSabor) {
  return (
    <div className="est-sabores-tabela e02-7-tabela-rolagem">
      <table className="e02-7-tabela" style={{ minWidth: 700 }}>
        <thead>
          <tr>
            <th scope="col">Sabor</th>
            <th scope="col" className="num">
              Estoque físico
            </th>
            <th scope="col" className="num">
              Reservado
            </th>
            <th scope="col" className="num">
              Disponível
            </th>
            <th scope="col">Situação</th>
            <th scope="col">Detalhes</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ chave, nome, produto, imagem, situacao }) => (
            <tr key={chave}>
              <td>
                <div className="e02-7-nome">
                  <FotoSabor imagem={imagem} />
                  <div>
                    <strong>{nome}</strong>
                    {produto?.ativo === false ? (
                      <small className="e02-7-suave">Produto inativo</small>
                    ) : (
                      <small className="e02-7-suave">
                        {produto ? "Vinculado ao catálogo" : "Sem vínculo confirmado"}
                      </small>
                    )}
                  </div>
                </div>
              </td>
              <td className="num">
                {situacao.fisico === null ? (
                  <small className="est-sabor-nao-cadastrado">
                    {situacoesSalgados.semEstoque.texto}
                  </small>
                ) : (
                  formatarQuantidade(situacao.fisico)
                )}
              </td>
              <td className="num e02-7-azul">
                {situacao.reservado === null ? (
                  <small className="est-sabor-nao-cadastrado">—</small>
                ) : (
                  formatarQuantidade(situacao.reservado)
                )}
              </td>
              <td
                className={
                  "num " +
                  (situacao.disponivel === null
                    ? ""
                    : situacao.disponivel > 0
                      ? "e02-7-verde"
                      : "e02-7-vermelho")
                }
              >
                {situacao.disponivel === null ? (
                  <small className="est-sabor-nao-cadastrado">
                    {situacoesSalgados.semEstoque.texto}
                  </small>
                ) : (
                  <strong>{formatarQuantidade(situacao.disponivel)}</strong>
                )}
              </td>
              <td>
                {situacao.fisico === null ? (
                  <SeloE02 tom="cinza">Não cadastrado</SeloE02>
                ) : situacao.alertas.includes("zerado") ? (
                  <SeloE02 tom="vermelho" icone={TriangleAlert}>
                    Zerado
                  </SeloE02>
                ) : situacao.abaixo ? (
                  <SeloE02 tom="ouro" icone={AlertTriangle}>
                    Abaixo do mínimo
                  </SeloE02>
                ) : (
                  <SeloE02 tom="verde" icone={CheckCircle2}>
                    Regular
                  </SeloE02>
                )}
              </td>
              <td>
                <button
                  type="button"
                  className="e02-7-btn e02-7-btn-mini"
                  aria-label={`Ver detalhes de ${nome}`}
                  title="Estoque mínimo, validade, lotes, movimentações e histórico"
                  onClick={() => onVer(chave)}
                >
                  <Eye size={15} aria-hidden /> Detalhes
                </button>
              </td>
            </tr>
          ))}
          {linhas.length === 0 && (
            <tr>
              <td colSpan={6}>
                <VazioE02>Nenhum sabor encontrado nesta categoria.</VazioE02>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** E02.8.B — total parcial é anunciado; nunca aparece como soma completa. */
const parcialTexto = (base: string, semCadastros: number) =>
  semCadastros ? `${base} · ${semCadastros} sem cadastro` : base;

function resumo(linhas: LinhaSabor[]) {
  const total = (campo: "fisico" | "reservado" | "disponivel") => {
    const valores = linhas.flatMap(({ situacao }) =>
      situacao[campo] === null ? [] : [situacao[campo]],
    );
    return valores.length ? valores.reduce((soma, valor) => soma + valor, 0) : null;
  };
  const semCadastros = (campo: "fisico" | "reservado" | "disponivel") =>
    linhas.filter(({ situacao }) => situacao[campo] === null).length;
  return {
    fisico: total("fisico"),
    reservado: total("reservado"),
    disponivel: total("disponivel"),
    semFisico: semCadastros("fisico"),
    semReservado: semCadastros("reservado"),
    semDisponivel: semCadastros("disponivel"),
    baixos: linhas.filter(({ situacao }) => situacao.abaixo).length,
    zerados: linhas.filter(({ situacao }) => situacao.alertas.includes("zerado")).length,
    alertas: linhas.filter(({ situacao }) =>
      situacao.alertas.some((a) => situacoesSalgados[a].tom === "vermelho" || a === "vencendo"),
    ).length,
  };
}

export function EstoqueCategorias({
  sabores,
  acoes,
  cadastrados,
}: {
  sabores: (LinhaSabor & { categoria: CategoriaSaborEstoque })[];
  acoes: AcoesSabor;
  cadastrados: number;
}) {
  const [categoria, setCategoria] = useState<CategoriaSaborEstoque | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<keyof typeof situacoesSalgados | "todos">("todos");
  const [abertos, setAbertos] = useState<Set<CategoriaSaborEstoque>>(() => new Set(["fritos"]));
  const termo = normalizarNomeSabor(busca);
  const filtrando = !!termo || situacao !== "todos";
  function filtrar(linhas: LinhaSabor[]) {
    return linhas.filter(
      (linha) =>
        normalizarNomeSabor(linha.nome).includes(termo) &&
        (situacao === "todos" || linha.situacao.alertas.includes(situacao)),
    );
  }
  function abrirTodos() {
    setAbertos(new Set(categoriasSaboresEstoque.map((item) => item.id)));
  }
  function alternarGrupo(id: CategoriaSaborEstoque) {
    setAbertos((anterior) => {
      const proximo = new Set(anterior);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  }
  const grupos = categoriasSaboresEstoque.map((item) => {
    const linhas = sabores.filter((sabor) => sabor.categoria === item.id);
    return {
      ...item,
      linhasVisiveis: filtrar(linhas),
      total: linhas.length,
      resumo: resumo(linhas),
    };
  });
  const gruposVisiveis = grupos.filter(
    (grupo) =>
      (categoria === "todos" || categoria === grupo.id) &&
      (!filtrando || !!grupo.linhasVisiveis.length),
  );
  const k = resumo(sabores);
  const semEstoque = sabores.filter(({ situacao }) => situacao.fisico === null).length;
  const comDados = semEstoque < sabores.length;
  const pendencias = [
    { rotulo: "Vínculos confirmados", valor: cadastrados, tom: "verde" as const },
    { rotulo: "Sem estoque cadastrado", valor: semEstoque, tom: "cinza" as const },
    {
      rotulo: "Mínimo não definido",
      valor: sabores.filter(
        ({ produto, situacao }) =>
          produto && situacao.fisico !== null && situacao.minimo === null,
      ).length,
      tom: "ouro" as const,
    },
    {
      rotulo: "Lotes próximos do vencimento",
      valor: comDados ? sabores.reduce((n, s) => n + s.situacao.vencendo, 0) : null,
      tom: "ouro" as const,
    },
    {
      rotulo: "Lotes vencidos",
      valor: comDados ? sabores.reduce((n, s) => n + s.situacao.vencidos, 0) : null,
      tom: "vermelho" as const,
    },
    {
      rotulo: "Reservas acima do físico",
      valor: comDados
        ? sabores.filter((s) => s.situacao.alertas.includes("excedente")).length
        : null,
      tom: "vermelho" as const,
    },
    { rotulo: "Abaixo do mínimo", valor: comDados ? k.baixos : null, tom: "ouro" as const },
    { rotulo: "Zerados", valor: comDados ? k.zerados : null, tom: "vermelho" as const },
  ];
  const alertasOperacionais = comDados
    ? (k.baixos + k.zerados) +
      sabores.reduce((n, s) => n + s.situacao.vencendo + s.situacao.vencidos, 0)
    : null;

  return (
    <>
      <div className="e02-7-kpis">
        <IndicadorE02
          icone={Layers}
          rotulo="Estoque físico"
          valor={formatarQuantidade(k.fisico)}
          detalhe={
            k.fisico === null
              ? "Nenhum sabor com estoque cadastrado"
              : parcialTexto("Somatório das unidades em lotes", k.semFisico)
          }
          tom="azul"
        />
        <IndicadorE02
          icone={LockKeyhole}
          rotulo="Reservado"
          valor={formatarQuantidade(k.reservado)}
          detalhe={
            k.reservado === null
              ? "Sem reservas registradas"
              : parcialTexto("Comprometido com pedidos", k.semReservado)
          }
          tom="ouro"
        />
        <IndicadorE02
          icone={CheckCircle2}
          rotulo="Disponível para venda"
          valor={formatarQuantidade(k.disponivel)}
          detalhe={
            k.disponivel === null
              ? "Desconhecido não é zero confirmado"
              : parcialTexto("Físico menos reservas", k.semDisponivel)
          }
          tom="verde"
        />
        <IndicadorE02
          icone={Package}
          rotulo="Sabores oficiais"
          valor={sabores.length}
          detalhe={`${cadastrados} vínculos confirmados`}
          tom="cinza"
        />
      </div>

      <PainelE02
        icone={AlertTriangle}
        titulo="Pendências e alertas operacionais"
        descricao={
          alertasOperacionais === null
            ? "Sem dados operacionais suficientes para calcular alertas"
            : `${alertasOperacionais} ${alertasOperacionais === 1 ? "ocorrência exige" : "ocorrências exigem"} acompanhamento`
        }
        corpoClassName="e02-7-sem-espaco"
      >
        <details className="est-sabores-pendencias">
          <summary>Ver todos os indicadores de pendência</summary>
          <div className="e02-7-minis" style={{ padding: "12px 14px 16px" }}>
            {pendencias.map(({ rotulo, valor, tom }) => (
              <MiniIndicadorE02
                key={rotulo}
                rotulo={rotulo}
                valor={formatarQuantidade(valor)}
                tom={tom}
              />
            ))}
          </div>
        </details>
      </PainelE02>

      <PainelE02
        icone={Layers}
        titulo="Saldos por categoria e sabor"
        descricao="Estoque físico, reservas e disponibilidade real por sabor oficial."
      >
        <div className="e02-7-empilhado">
          <div className="est-sabores-controles">
            <div
              className="neia-a02-filtros est-sabores-filtros"
              role="group"
              aria-label="Categorias de salgados"
            >
              <button aria-pressed={categoria === "todos"} onClick={() => setCategoria("todos")}>
                Todos ({sabores.length})
              </button>
              {grupos.map(({ id, nome, total }) => {
                const Icone = icones[id];
                return (
                  <button
                    key={id}
                    aria-pressed={categoria === id}
                    onClick={() => {
                      setCategoria(id);
                      setAbertos((atual) => new Set([...atual, id]));
                    }}
                  >
                    <Icone size={17} aria-hidden /> {nome} ({total})
                  </button>
                );
              })}
            </div>
            <div className="est-sabores-consulta">
              <BuscaE02
                ariaLabel="Buscar sabor"
                placeholder="Buscar sabor"
                valor={busca}
                onChange={(valor) => {
                  setBusca(valor);
                  if (!filtrando) abrirTodos();
                }}
              />
              <CampoE02 rotulo="Situação">
                <SelectE02
                  aria-label="Filtrar por situação"
                  value={situacao}
                  onChange={(event) => {
                    setSituacao(event.target.value as typeof situacao);
                    if (!filtrando) abrirTodos();
                  }}
                >
                  <option value="todos">Todas as situações</option>
                  {Object.entries(situacoesSalgados).map(([chave, item]) => (
                    <option key={chave} value={chave}>
                      {item.texto}
                    </option>
                  ))}
                </SelectE02>
              </CampoE02>
            </div>
          </div>
          {cadastrados !== sabores.length && (
            <p className="est-sabores-nota">
              Cadastro oficial preparado: {sabores.length} sabores no catálogo canônico e{" "}
              {cadastrados} vínculos confirmados no estoque. {sabores.length - cadastrados}{" "}
              aguardando vínculo.
            </p>
          )}
          <div className="est-sabores-grupos">
            {gruposVisiveis.map(({ id, nome, total, linhasVisiveis, resumo: totais }) => {
              const Icone = icones[id];
              const aberto = abertos.has(id);
              return (
                <section
                  className="e02-7-painel est-sabores-grupo"
                  key={id}
                  data-categoria={id}
                  aria-label={`${nome} · ${total} sabores`}
                >
                  <h2 style={{ margin: 0 }}>
                    <button
                      className="est-sabores-grupo-botao e02-7-painel-cabecalho"
                      aria-expanded={aberto}
                      aria-controls={`est-sabores-grupo-${id}`}
                      onClick={() => alternarGrupo(id)}
                    >
                      <span className="est-sabores-grupo-titulo">
                        <span className="e02-7-painel-titulo">
                          <span className="e02-7-kpi-icone e02-7-tom-ouro">
                            <Icone size={23} aria-hidden />
                          </span>
                          <span>
                            <strong>{nome}</strong>
                            <small>{total} sabores</small>
                          </span>
                        </span>
                      </span>
                      <span className="est-sabores-totais">
                        <span>
                          Físico <b>{formatarQuantidade(totais.fisico)}</b>
                        </span>
                        <span>
                          Reservado{" "}
                          <b className="e02-7-azul">{formatarQuantidade(totais.reservado)}</b>
                        </span>
                        <span>
                          Disponível{" "}
                          <b className="e02-7-verde">{formatarQuantidade(totais.disponivel)}</b>
                        </span>
                        <span className={totais.alertas ? "e02-7-vermelho" : "e02-7-suave"}>
                          <AlertTriangle size={15} aria-hidden />{" "}
                          {totais.fisico === null
                            ? "Sem dados"
                            : `${totais.alertas} ${totais.alertas === 1 ? "alerta" : "alertas"}`}
                        </span>
                      </span>
                      <ChevronDown className="est-sabores-chevron" size={20} aria-hidden />
                    </button>
                  </h2>
                  <div id={`est-sabores-grupo-${id}`} hidden={!aberto}>
                    {aberto && <TabelaSabores linhas={linhasVisiveis} {...acoes} />}
                  </div>
                </section>
              );
            })}
            {!gruposVisiveis.length && <VazioE02>Nenhum sabor encontrado.</VazioE02>}
          </div>
        </div>
      </PainelE02>
    </>
  );
}
