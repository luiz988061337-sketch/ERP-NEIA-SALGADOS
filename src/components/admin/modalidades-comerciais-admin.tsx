import { useCatalogoComercialBanco } from "@/lib/catalogo-comercial-banco";
import { gravarPrecosCategoria } from "@/lib/catalogo-comercial-admin";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ClipboardList,
  Layers,
  Save,
  Settings2,
  Snowflake,
  Store,
  TicketPercent,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DetalheCabecalhoE02,
  IndicadorE02,
  ListaInfoE02,
  MiniIndicadorE02,
  PainelE02,
  SecaoDetalheE02,
  SeloE02,
  AvisoE02,
} from "@/components/admin/e02-7-layout";
import { brl } from "@/lib/format";
import {
  categoriasSaboresEstoque,
  type CategoriaSaborEstoque,
} from "@/lib/catalogo-sabores-estoque";
import {
  PRECOS_REFERENCIA_50,
  regraQuantidadeModalidade,
  type ModalidadePDV,
} from "@/lib/pdv-modalidades";
import {
  carregarConfiguracaoModalidades,
  precoPositivo,
  salvarConfiguracaoModalidades,
  type ConfiguracaoModalidades,
} from "@/lib/configuracao-comercial";

const MODALIDADES: Array<{
  id: ModalidadePDV;
  nome: string;
  detalhe: string;
  icone: typeof Store;
}> = [
  {
    id: "monte-combo",
    nome: "Monte seu Combo",
    detalhe: "Escolha sabor a sabor; total físico em múltiplos de 50.",
    icone: Layers,
  },
  {
    id: "sabor-50",
    nome: "Venda por sabor",
    detalhe: "Quantidade central informativa; sem venda avulsa.",
    icone: Store,
  },
  {
    id: "congelado",
    nome: "Congelados",
    detalhe: "Preço próprio por unidade e destino à separação/embalagem.",
    icone: Snowflake,
  },
  {
    id: "combo-pronto",
    nome: "Combos prontos",
    detalhe: "Somente composição fixa, confirmada e com vínculos.",
    icone: TicketPercent,
  },
  {
    id: "bebida",
    nome: "Refrigerantes",
    detalhe: "Estoque próprio; nunca consome estoque de salgados.",
    icone: Wallet,
  },
];

const REFERENCIA_50: Record<CategoriaSaborEstoque, number> = {
  fritos: PRECOS_REFERENCIA_50["fritos-50"],
  "mini-pasteis": PRECOS_REFERENCIA_50["pasteis-50"],
  assados: PRECOS_REFERENCIA_50["assados-50"],
  empadas: PRECOS_REFERENCIA_50["empadas-50"],
  "mini-pizzas": PRECOS_REFERENCIA_50["pizzas-50"],
};

type RascunhoPrecos = Record<keyof ConfiguracaoModalidades, Record<CategoriaSaborEstoque, string>>;

function paraRascunho(configuracao: ConfiguracaoModalidades): RascunhoPrecos {
  const grupo = (precos: Record<CategoriaSaborEstoque, number | null>) =>
    Object.fromEntries(
      categoriasSaboresEstoque.map((categoria) => [
        categoria.id,
        precos[categoria.id]?.toString() ?? "",
      ]),
    ) as Record<CategoriaSaborEstoque, string>;
  return {
    monteCombo: grupo(configuracao.monteCombo),
    vendaSabor50: grupo(configuracao.vendaSabor50),
    congelados: grupo(configuracao.congelados),
  };
}

export function ModalidadesComerciaisAdmin({ demo = false }: { demo?: boolean }) {
  const cliente = useQueryClient();
  const catalogo = useCatalogoComercialBanco("cadastro", !demo);
  useEffect(() => {
    if (!demo && catalogo.pronto) setRascunho(paraRascunho(catalogo.configuracaoModalidades));
  }, [demo, catalogo.pronto, catalogo.configuracaoModalidades]);
  const [rascunho, setRascunho] = useState<RascunhoPrecos>(() =>
    paraRascunho(demo ? carregarConfiguracaoModalidades() : catalogo.configuracaoModalidades),
  );
  const [mensagem, setMensagem] = useState("");

  function alterar(
    grupo: keyof ConfiguracaoModalidades,
    categoria: CategoriaSaborEstoque,
    valor: string,
  ) {
    setRascunho((atual) => ({
      ...atual,
      [grupo]: { ...atual[grupo], [categoria]: valor.replace(/[^\d.,]/g, "") },
    }));
    setMensagem("");
  }

  async function salvar() {
    if (!demo && !catalogo.pronto) return;
    const grupo = (valores: Record<CategoriaSaborEstoque, string>) =>
      Object.fromEntries(
        categoriasSaboresEstoque.map((categoria) => [
          categoria.id,
          precoPositivo(valores[categoria.id].replace(",", ".")),
        ]),
      ) as ConfiguracaoModalidades[keyof ConfiguracaoModalidades];
    const configuracao = {
      monteCombo: grupo(rascunho.monteCombo),
      vendaSabor50: grupo(rascunho.vendaSabor50),
      congelados: grupo(rascunho.congelados),
    };
    try {
      if (demo) salvarConfiguracaoModalidades(configuracao);
      else {
        await gravarPrecosCategoria(configuracao);
        await cliente.invalidateQueries({ queryKey: ["catalogo-comercial-banco"] });
      }
      setMensagem(demo ? "Prévia de preços atualizada." : "Preços salvos no cadastro.");
    } catch {
      setMensagem("O cadastro recusou a gravação dos preços.");
    }
  }

  const grupos = [
    ["monteCombo", "Monte seu Combo — preço por 50", true],
    ["vendaSabor50", "Venda por sabor — preço por 50", true],
    ["congelados", "Congelados — preço padrão por unidade", false],
  ] as const;
  const configurados = grupos.reduce(
    (total, [grupo]) =>
      total +
      categoriasSaboresEstoque.filter((categoria) => rascunho[grupo][categoria.id] !== "").length,
    0,
  );

  return (
    <div className="e02-7-empilhado" data-testid="configuracao-modalidades">
      <div className="e02-7-kpis">
        <IndicadorE02
          icone={Settings2}
          rotulo="Modalidades comerciais"
          valor={MODALIDADES.length}
          detalhe="Regras fixas e independentes"
          tom="ouro"
        />
        <IndicadorE02
          icone={Layers}
          rotulo="Categorias de sabor"
          valor={categoriasSaboresEstoque.length}
          detalhe="Base canônica do catálogo"
          tom="azul"
        />
        <IndicadorE02
          icone={Wallet}
          rotulo="Preços configurados"
          valor={`${configurados}/${grupos.length * categoriasSaboresEstoque.length}`}
          detalhe={demo ? "Prévia local" : "Gravados no cadastro"}
          tom="verde"
        />
        <IndicadorE02
          icone={TicketPercent}
          rotulo="Grupos de preço"
          valor={grupos.length}
          detalhe="Monte, por sabor e congelados"
          tom="cinza"
        />
      </div>

      <div className="e02-7-grade">
        <PainelE02
          icone={Settings2}
          titulo="Regras das cinco modalidades"
          descricao="Quantidade mínima, passo e digitação são definidos pela regra canônica do PDV."
        >
          <div
            className="e02-7-minis"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))" }}
          >
            {MODALIDADES.map((modalidade) => {
              const regra = regraQuantidadeModalidade(modalidade.id);
              const Icone = modalidade.icone;
              return (
                <section key={modalidade.id} className="e02-7-detalhe-secao">
                  <header>
                    <h4>
                      <Icone size={16} aria-hidden /> {modalidade.nome}
                    </h4>
                  </header>
                  <p className="e02-7-texto-apoio">{modalidade.detalhe}</p>
                  <ListaInfoE02
                    itens={[
                      ["Mínimo", regra.minimo],
                      ["Passo", regra.passo],
                      ["Digitação", regra.permitirDigitacao ? "Permitida" : "Bloqueada"],
                    ]}
                  />
                </section>
              );
            })}
          </div>
        </PainelE02>

        <aside className="e02-7-detalhe">
          <PainelE02
            icone={ClipboardList}
            titulo="Referências por 50"
            descricao="Valores de referência do catálogo, sem gravação automática."
          >
            <DetalheCabecalhoE02
              titulo="Tabela oficial"
              subtitulo="Fonte única compartilhada com o PDV e o cardápio digital."
              avatar={<Wallet size={28} aria-hidden />}
              selos={<SeloE02 tom="ouro">Referência</SeloE02>}
            />
            <div className="e02-7-minis">
              {categoriasSaboresEstoque.map((categoria) => (
                <MiniIndicadorE02
                  key={categoria.id}
                  icone={Layers}
                  rotulo={categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}
                  valor={brl(REFERENCIA_50[categoria.id])}
                  detalhe="por 50 unidades"
                  tom="azul"
                />
              ))}
            </div>
            <AvisoE02 tom="ouro" icone={Settings2}>
              Referência não é gravação automática e não sobrescreve preço existente. Exceções por
              sabor ficam no Cadastro de Produtos.
            </AvisoE02>
          </PainelE02>
        </aside>
      </div>

      <PainelE02
        icone={ClipboardList}
        titulo="Preços padrão por categoria"
        descricao="Monte seu Combo, venda por sabor e congelados são independentes."
      >
        <div className="e02-7-form">
          {grupos.map(([grupo, titulo, temReferencia]) => (
            <SecaoDetalheE02
              key={grupo}
              icone={grupo === "congelados" ? Snowflake : Wallet}
              titulo={titulo}
            >
              <div className="e02-7-form-grade">
                {categoriasSaboresEstoque.map((categoria) => (
                  <label key={categoria.id}>
                    <span>{categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}</span>
                    <Input
                      aria-label={`${titulo}: ${categoria.nome}`}
                      inputMode="decimal"
                      value={rascunho[grupo][categoria.id]}
                      onChange={(e) => alterar(grupo, categoria.id, e.target.value)}
                      placeholder={
                        temReferencia
                          ? `Ref. ${REFERENCIA_50[categoria.id].toFixed(2).replace(".", ",")}`
                          : "Não configurado"
                      }
                    />
                  </label>
                ))}
              </div>
            </SecaoDetalheE02>
          ))}
          <div className="e02-7-form-acoes">
            <Button type="button" className="e02-7-btn e02-7-btn-ouro" onClick={salvar}>
              <Save size={16} aria-hidden /> {demo ? "Salvar prévia local" : "Salvar preços no cadastro"}
            </Button>
            <span className="e02-7-texto-apoio">
              {demo
                ? "Prévia local sem gravação no banco."
                : "A gravação passa pelo contrato comercial do banco; exceções por sabor ficam no Cadastro de Produtos."}
            </span>
          </div>
          {mensagem && (
            <p role="status" className="e02-7-verde" style={{ margin: 0 }}>
              {mensagem}
            </p>
          )}
        </div>
      </PainelE02>
    </div>
  );
}
