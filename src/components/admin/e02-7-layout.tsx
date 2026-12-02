import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import "./e02-7-layout.css";

/**
 * E02.7.1 — sistema visual das 17 abas aprovadas.
 *
 * Reproduz a organização das referências `docs/referencias-visuais/v01/E02.7`:
 * cabeçalho com ícone, barra de abas, indicadores com tom, painéis com cabeçalho,
 * barra de filtros, tabela com seleção e rodapé de paginação, além dos painéis
 * laterais de detalhe. Escopo estrito: nenhum destes componentes é usado fora
 * do Cadastro de Produtos/Combos, do Estoque de Salgados e do Estoque de
 * Embalagens, e todas as classes começam com `e02-7-`.
 */

export type TomE02 = "ouro" | "azul" | "verde" | "vermelho" | "cinza";

export const ABAS_CATALOGO = [
  "Produtos",
  "Montar Combo",
  "Combos Prontos",
  "Promoções",
  "Sabores e Categorias",
  "Modalidades",
  "Embalagens",
] as const;
export type AbaCatalogo = (typeof ABAS_CATALOGO)[number];

export function CabecalhoE02({
  icone: Icone,
  titulo,
  descricao,
  acoes,
}: {
  icone: LucideIcon;
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
}) {
  return (
    <header className="e02-7-cabecalho">
      <div className="e02-7-cabecalho-identidade">
        <span className="e02-7-cabecalho-icone" aria-hidden>
          <Icone size={26} />
        </span>
        <div className="e02-7-cabecalho-texto">
          <h1>{titulo}</h1>
          {descricao && <p>{descricao}</p>}
        </div>
      </div>
      {acoes && <div className="e02-7-cabecalho-acoes">{acoes}</div>}
    </header>
  );
}

export function AbasE02({
  abas,
  ativa,
  onSelecionar,
  ariaLabel = "Seções",
}: {
  abas: readonly string[];
  ativa: string;
  onSelecionar: (aba: string) => void;
  ariaLabel?: string;
}) {
  return (
    <nav className="e02-7-abas" aria-label={ariaLabel}>
      {abas.map((aba) => (
        <button
          key={aba}
          type="button"
          aria-current={ativa === aba ? "page" : undefined}
          onClick={() => onSelecionar(aba)}
        >
          {aba}
        </button>
      ))}
    </nav>
  );
}

export function IndicadorE02({
  icone: Icone,
  rotulo,
  valor,
  detalhe,
  tom = "ouro",
  delta,
  deltaTom,
}: {
  icone: LucideIcon;
  rotulo: string;
  valor: ReactNode;
  detalhe?: ReactNode;
  tom?: TomE02;
  delta?: string;
  deltaTom?: "verde" | "azul" | "vermelho" | "ouro";
}) {
  return (
    <section className={`e02-7-kpi e02-7-tom-${tom}`}>
      <span className="e02-7-kpi-icone" aria-hidden>
        <Icone size={21} />
      </span>
      <div className="e02-7-kpi-corpo">
        <p>{rotulo}</p>
        <strong>{valor}</strong>
        {delta && (
          <span className={`e02-7-kpi-delta e02-7-tom-${deltaTom ?? "verde"}`}>{delta}</span>
        )}
        {detalhe && <small>{detalhe}</small>}
      </div>
      <Icone className="e02-7-kpi-fantasma" size={66} aria-hidden />
    </section>
  );
}

export function PainelE02({
  icone: Icone,
  titulo,
  descricao,
  acoes,
  children,
  className,
  corpoClassName,
}: {
  icone?: LucideIcon;
  titulo?: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
  corpoClassName?: string;
}) {
  return (
    <section className={["e02-7-painel", className].filter(Boolean).join(" ")}>
      {titulo && (
        <header className="e02-7-painel-cabecalho">
          <div className="e02-7-painel-titulo">
            {Icone && <Icone size={19} aria-hidden />}
            <div>
              <h2>{titulo}</h2>
              {descricao && <p>{descricao}</p>}
            </div>
          </div>
          {acoes && <div className="e02-7-painel-acoes">{acoes}</div>}
        </header>
      )}
      <div className={["e02-7-painel-corpo", corpoClassName].filter(Boolean).join(" ")}>
        {children}
      </div>
    </section>
  );
}

export function BarraFiltrosE02({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={["e02-7-barra-filtros", className].filter(Boolean).join(" ")}>
      {children}
    </section>
  );
}

export function CampoE02({
  rotulo,
  children,
  className,
}: {
  rotulo?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={["e02-7-campo", className].filter(Boolean).join(" ")}>
      {rotulo && <span>{rotulo}</span>}
      {children}
    </label>
  );
}

export function BuscaE02({
  valor,
  onChange,
  placeholder,
  ariaLabel,
  className,
}: {
  valor: string;
  onChange: (valor: string) => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <label className={["e02-7-busca", className].filter(Boolean).join(" ")}>
      <Search size={17} aria-hidden />
      <input
        type="search"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={valor}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function SelectE02(props: ComponentProps<"select">) {
  const { className, ...resto } = props;
  return <select className={["e02-7-select", className].filter(Boolean).join(" ")} {...resto} />;
}

export function SeloE02({
  tom = "cinza",
  icone: Icone,
  children,
}: {
  tom?: TomE02;
  icone?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className={`e02-7-selo e02-7-selo-${tom}`}>
      {Icone && <Icone size={13} aria-hidden />}
      {children}
    </span>
  );
}

export function AvisoE02({
  tom = "ouro",
  icone: Icone,
  children,
}: {
  tom?: TomE02;
  icone?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className={`e02-7-aviso e02-7-aviso-${tom}`}>
      {Icone && <Icone size={18} aria-hidden />}
      <div>{children}</div>
    </div>
  );
}

export function MiniIndicadorE02({
  rotulo,
  valor,
  detalhe,
  tom = "ouro",
  icone: Icone,
}: {
  rotulo: string;
  valor: ReactNode;
  detalhe?: ReactNode;
  tom?: TomE02;
  icone?: LucideIcon;
}) {
  return (
    <div className={`e02-7-mini e02-7-tom-${tom}`}>
      {Icone && <Icone size={17} aria-hidden />}
      <div>
        <span>{rotulo}</span>
        <b>{valor}</b>
        {detalhe && <small>{detalhe}</small>}
      </div>
    </div>
  );
}

export function InterruptorE02({
  rotulo,
  descricao,
  checked,
  onChange,
  disabled,
}: {
  rotulo: string;
  descricao?: ReactNode;
  checked: boolean;
  onChange: (valor: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className={"e02-7-interruptor" + (disabled ? " e02-7-interruptor-desativado" : "")}>
      <span className="e02-7-interruptor-texto">
        <b>{rotulo}</b>
        {descricao ? <small>{descricao}</small> : null}
      </span>
      <Switch
        aria-label={rotulo}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}

export function DetalheCabecalhoE02({
  titulo,
  subtitulo,
  avatar,
  selos,
  acoes,
  direita,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  avatar?: ReactNode;
  selos?: ReactNode;
  acoes?: ReactNode;
  direita?: ReactNode;
}) {
  return (
    <div className="e02-7-detalhe-hero">
      {avatar && <span className="e02-7-detalhe-avatar">{avatar}</span>}
      <div className="e02-7-detalhe-identidade">
        <div className="e02-7-detalhe-titulo">
          <h3>{titulo}</h3>
          {direita}
        </div>
        {subtitulo && <p>{subtitulo}</p>}
        {selos && <div className="e02-7-detalhe-selos">{selos}</div>}
        {acoes && <div className="e02-7-detalhe-acoes">{acoes}</div>}
      </div>
    </div>
  );
}

export function SecaoDetalheE02({
  icone: Icone,
  titulo,
  children,
  acoes,
}: {
  icone?: LucideIcon;
  titulo: string;
  children: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <section className="e02-7-detalhe-secao">
      <header>
        <h4>
          {Icone && <Icone size={16} aria-hidden />}
          {titulo}
        </h4>
        {acoes}
      </header>
      {children}
    </section>
  );
}

export function ListaInfoE02({ itens }: { itens: Array<[ReactNode, ReactNode]> }) {
  return (
    <dl className="e02-7-info">
      {itens.map(([rotulo, valor], indice) => (
        <div key={indice}>
          <dt>{rotulo}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function VazioE02({ children }: { children: ReactNode }) {
  return <p className="e02-7-vazio">{children}</p>;
}

export function TrilhaE02({
  passos,
}: {
  passos: Array<{ rotulo: string; detalhe?: string; estado: "feito" | "atual" | "futuro" }>;
}) {
  return (
    <ol className="e02-7-trilha">
      {passos.map((passo, indice) => (
        <li key={indice} data-estado={passo.estado}>
          <b>{passo.rotulo}</b>
          {passo.detalhe && <small>{passo.detalhe}</small>}
        </li>
      ))}
    </ol>
  );
}

export function usePaginacao<T>(itens: readonly T[], porPaginaInicial = 10) {
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(porPaginaInicial);
  const paginas = Math.max(1, Math.ceil(itens.length / porPagina));
  const paginaAtual = Math.min(Math.max(1, pagina), paginas);
  const inicio = (paginaAtual - 1) * porPagina;
  const visiveis = useMemo(
    () => itens.slice(inicio, inicio + porPagina),
    [itens, inicio, porPagina],
  );
  return {
    visiveis,
    total: itens.length,
    inicio,
    pagina: paginaAtual,
    paginas,
    porPagina,
    setPagina,
    setPorPagina: (valor: number) => {
      setPorPagina(valor);
      setPagina(1);
    },
  };
}

export function PaginacaoE02({
  total,
  inicio,
  quantidade,
  porPagina,
  setPorPagina,
  pagina,
  paginas,
  setPagina,
  rotulo = "itens encontrados",
}: {
  total: number;
  inicio: number;
  quantidade: number;
  porPagina: number;
  setPorPagina: (valor: number) => void;
  pagina: number;
  paginas: number;
  setPagina: (valor: number) => void;
  rotulo?: string;
}) {
  const numeros = useMemo(() => {
    const inicioJanela = Math.max(1, Math.min(pagina - 2, paginas - 4));
    const fim = Math.min(paginas, inicioJanela + 4);
    const lista: number[] = [];
    for (let numero = inicioJanela; numero <= fim; numero += 1) lista.push(numero);
    return lista;
  }, [pagina, paginas]);
  const primeiro = total === 0 ? 0 : inicio + 1;
  const ultimo = inicio + quantidade;
  return (
    <div className="e02-7-rodape-tabela">
      <span>
        {total === 0
          ? `Nenhum ${rotulo.replace(/s encontrados$/, "")} encontrado`
          : `Mostrando ${primeiro}–${ultimo} de ${total} ${rotulo}`}
      </span>
      <div className="e02-7-rodape-controles">
        <label>
          Itens por página
          <select
            aria-label="Itens por página"
            value={porPagina}
            onChange={(event) => setPorPagina(Number(event.target.value))}
          >
            {[8, 10, 25, 50].map((valor) => (
              <option key={valor} value={valor}>
                {valor}
              </option>
            ))}
          </select>
        </label>
        <div className="e02-7-paginas">
          <button
            type="button"
            aria-label="Página anterior"
            disabled={pagina <= 1}
            onClick={() => setPagina(Math.max(1, pagina - 1))}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          {numeros.map((numero) => (
            <button
              key={numero}
              type="button"
              aria-current={numero === pagina ? "page" : undefined}
              onClick={() => setPagina(numero)}
            >
              {numero}
            </button>
          ))}
          <button
            type="button"
            aria-label="Próxima página"
            disabled={pagina >= paginas}
            onClick={() => setPagina(Math.min(paginas, pagina + 1))}
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
