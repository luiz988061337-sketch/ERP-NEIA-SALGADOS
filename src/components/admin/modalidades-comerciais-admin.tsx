import { useState } from "react";
import { ClipboardList, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PainelVisual } from "@/components/admin/visual-v01";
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

const MODALIDADES: Array<{ id: ModalidadePDV; nome: string; detalhe: string }> = [
  {
    id: "monte-combo",
    nome: "Monte seu Combo",
    detalhe: "Escolha sabor a sabor; total físico em múltiplos de 50.",
  },
  {
    id: "sabor-50",
    nome: "Venda por sabor",
    detalhe: "Quantidade central informativa; sem venda avulsa.",
  },
  {
    id: "congelado",
    nome: "Congelados",
    detalhe: "Preço próprio por unidade e destino à separação/embalagem.",
  },
  {
    id: "combo-pronto",
    nome: "Combos prontos",
    detalhe: "Somente composição fixa, confirmada e com vínculos.",
  },
  {
    id: "bebida",
    nome: "Refrigerantes",
    detalhe: "Estoque próprio; nunca consome estoque de salgados.",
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

export function ModalidadesComerciaisAdmin() {
  const [rascunho, setRascunho] = useState<RascunhoPrecos>(() =>
    paraRascunho(carregarConfiguracaoModalidades()),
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

  function salvar() {
    const grupo = (valores: Record<CategoriaSaborEstoque, string>) =>
      Object.fromEntries(
        categoriasSaboresEstoque.map((categoria) => [
          categoria.id,
          precoPositivo(valores[categoria.id].replace(",", ".")),
        ]),
      ) as ConfiguracaoModalidades[keyof ConfiguracaoModalidades];
    salvarConfiguracaoModalidades({
      monteCombo: grupo(rascunho.monteCombo),
      vendaSabor50: grupo(rascunho.vendaSabor50),
      congelados: grupo(rascunho.congelados),
    });
    setMensagem("Configuração comercial salva neste navegador. Nenhum preço remoto foi alterado.");
  }

  return (
    <div className="space-y-4" data-testid="configuracao-modalidades">
      <PainelVisual titulo="Regras das cinco modalidades" icone={Settings2}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {MODALIDADES.map((modalidade) => {
            const regra = regraQuantidadeModalidade(modalidade.id);
            return (
              <section
                key={modalidade.id}
                className="rounded-md border border-border/60 bg-background/40 p-3"
              >
                <h3 className="font-semibold">{modalidade.nome}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{modalidade.detalhe}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div>
                    <dt className="text-muted-foreground">Mínimo</dt>
                    <dd className="font-bold">{regra.minimo}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Passo</dt>
                    <dd className="font-bold">{regra.passo}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Digitação</dt>
                    <dd className="font-bold">{regra.permitirDigitacao ? "Sim" : "Não"}</dd>
                  </div>
                </dl>
              </section>
            );
          })}
        </div>
      </PainelVisual>

      <PainelVisual titulo="Preços padrão por categoria" icone={ClipboardList}>
        <p className="text-sm text-muted-foreground">
          Monte seu Combo, venda por sabor e congelados são independentes. Exceções por sabor ficam
          no Cadastro de Produtos.
        </p>
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
          Referências por 50: Fritos R$ 42,50 · Mini Pastéis R$ 45,00 · Assados R$ 50,00 · Mini
          Pizzas R$ 54,00 · Mini Empadas R$ 54,00. Referência não é gravação automática e não
          sobrescreve preço existente.
        </p>
        {(
          [
            ["monteCombo", "Monte seu Combo — preço por 50", true],
            ["vendaSabor50", "Venda por sabor — preço por 50", true],
            ["congelados", "Congelados — preço padrão por unidade", false],
          ] as const
        ).map(([grupo, titulo, temReferencia]) => (
          <fieldset key={grupo} className="space-y-2 rounded-md border border-border/60 p-3">
            <legend className="px-1 text-sm font-semibold">{titulo}</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {categoriasSaboresEstoque.map((categoria) => (
                <label key={categoria.id} className="space-y-1 text-xs">
                  <span className="font-semibold">
                    {categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}
                  </span>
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
          </fieldset>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" className="visual-v01-acao" onClick={salvar}>
            <Save size={16} aria-hidden /> Salvar configuração local
          </Button>
          <span className="text-xs text-muted-foreground">
            Persistência canônica depende de autorização de migration e contrato.
          </span>
        </div>
        {mensagem && (
          <p role="status" className="text-sm text-emerald-600">
            {mensagem}
          </p>
        )}
      </PainelVisual>
    </div>
  );
}
