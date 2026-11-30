import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Link2,
  Pencil,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PainelVisual } from "@/components/admin/visual-v01";
import { categoriasSaboresEstoque } from "@/lib/catalogo-sabores-estoque";
import {
  CATEGORIAS_COMBO_CADASTRO,
  COMBOS_TESTE,
  criarComboTeste,
  totalDaComposicao,
  validarComboCadastro,
  type ComboCadastro,
  type SaborParaCombo,
} from "@/lib/combo-cadastro";
import { PASSO_COMBO } from "@/lib/totals";

function novoId() {
  return globalThis.crypto?.randomUUID?.() ?? `combo-${Date.now()}`;
}

function comboVazio(): ComboCadastro {
  return {
    id: "",
    nome: "",
    categoria: "Fritos",
    descricao: "",
    preco: 0,
    disponivel: false,
    composicao: "fixa",
    quantidades: {},
  };
}

/**
 * Cadastro operacional de combos na aba Combos do admin.
 *
 * Nesta etapa os rascunhos ficam apenas em memória: nenhuma gravação remota,
 * migration ou escrita em banco é realizada. A ativação operacional depende
 * dos vínculos oficiais e do contrato 0129 autorizado pelo proprietário.
 */
export function CadastroCombosAdmin({
  sabores,
  combos,
  onSalvar,
}: {
  sabores: readonly SaborParaCombo[];
  combos: readonly ComboCadastro[];
  onSalvar: (combo: ComboCadastro) => void;
}) {
  const [dados, setDados] = useState<ComboCadastro>(comboVazio());
  const [formAberto, setFormAberto] = useState(false);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [mensagem, setMensagem] = useState("");

  const validacao = useMemo(() => validarComboCadastro(dados, sabores), [dados, sabores]);
  const total = totalDaComposicao(dados.quantidades);

  function abrirNovo() {
    setDados(comboVazio());
    setFormAberto(true);
    setTentouSalvar(false);
    setMensagem("");
  }

  function abrirEdicao(combo: ComboCadastro) {
    setDados({ ...combo, quantidades: { ...combo.quantidades } });
    setFormAberto(true);
    setTentouSalvar(false);
    setMensagem("");
  }

  function preencherTeste(indice: number) {
    const modelo = COMBOS_TESTE[indice];
    if (!modelo) return;
    setDados({
      ...criarComboTeste(indice, dados.id || novoId()),
      composicao: dados.composicao,
      disponivel: dados.disponivel,
    });
    setTentouSalvar(false);
    setMensagem(`Combo ${modelo.nome} preenchido para conferência. Nada foi gravado no banco.`);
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

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setTentouSalvar(true);
    if (!validacao.ok) {
      setMensagem("Revise os erros antes de salvar o rascunho.");
      return;
    }
    onSalvar({
      ...dados,
      id: dados.id || novoId(),
      disponivel: false,
    });
    setFormAberto(false);
    setTentouSalvar(false);
    setMensagem(
      validacao.podeAtivar
        ? "Rascunho salvo localmente. A ativação operacional depende da autorização de vínculos e da migration 0129."
        : "Rascunho salvo localmente. Não é possível ativar operacionalmente enquanto houver sabores sem vínculo.",
    );
  }

  return (
    <PainelVisual icone={ClipboardList} titulo="Cadastro de combos">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Composição por sabor com quantidade física. O combo não usa estoque comercial próprio.
        </p>
        <Button type="button" className="visual-v01-acao" onClick={abrirNovo}>
          <Plus size={16} aria-hidden /> Cadastrar combo
        </Button>
      </div>

      <div className="visual-v01-cards">
        <div className="visual-v01-card">
          <p className="visual-v01-titulo"><Link2 size={17} aria-hidden /> Sabores oficiais</p>
          <b className="visual-v01-valor">{sabores.length}</b>
        </div>
        <div className="visual-v01-card">
          <p className="visual-v01-titulo"><CheckCircle2 size={17} aria-hidden /> Vínculos confirmados</p>
          <b className="visual-v01-valor">{sabores.filter((s) => !!s.produto_id).length}</b>
        </div>
        <div className="visual-v01-card">
          <p className="visual-v01-titulo"><ClipboardList size={17} aria-hidden /> Rascunhos locais</p>
          <b className="visual-v01-valor">{combos.length}</b>
        </div>
      </div>

      {combos.length > 0 && (
        <div className="space-y-2">
          {combos.map((combo) => (
            <div
              key={combo.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background/40 px-3 py-2"
            >
              <span>
                <b>{combo.nome}</b> · {combo.categoria} · {totalDaComposicao(combo.quantidades)} salgados ·{" "}
                {combo.preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              </span>
              <Button type="button" variant="outline" onClick={() => abrirEdicao(combo)}>
                <Pencil size={15} aria-hidden /> Editar rascunho
              </Button>
            </div>
          ))}
        </div>
      )}

      {formAberto && (
        <form className="space-y-4 rounded-md border border-border/60 bg-background/30 p-3" onSubmit={salvar}>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => preencherTeste(0)}>
              Preencher TESTE 50 FRITOS
            </Button>
            <Button type="button" variant="outline" onClick={() => preencherTeste(1)}>
              Preencher TESTE 50 VARIADOS
            </Button>
            <span className="text-xs text-muted-foreground">
              Preços de teste: R$ 42,50 e R$ 50,00. Nenhum dado é gravado no banco nesta etapa.
            </span>
          </div>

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
                onChange={(e) => setDados({ ...dados, categoria: e.target.value })}
              >
                {CATEGORIAS_COMBO_CADASTRO.map((categoria) => (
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

          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1">
              <span className="text-sm font-semibold">Preço de venda</span>
              <Input
                aria-label="Preço de venda do combo"
                type="number"
                min={0}
                step="0.01"
                value={dados.preco || ""}
                onChange={(e) => setDados({ ...dados, preco: Number(e.target.value) })}
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-semibold">Tipo de composição</span>
              <select
                aria-label="Tipo de composição"
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={dados.composicao}
                onChange={(e) =>
                  setDados({ ...dados, composicao: e.target.value as ComboCadastro["composicao"] })
                }
              >
                <option value="fixa">Fixa por sabor</option>
                <option value="personalizada">Personalizada aprovada</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2">
              <input
                type="checkbox"
                aria-label="Disponibilidade comercial"
                checked={dados.disponivel}
                onChange={(e) => setDados({ ...dados, disponivel: e.target.checked })}
              />
              <span className="text-sm font-semibold">Disponibilidade comercial</span>
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold">Composição por sabor oficial</p>
              <p className="text-xs text-muted-foreground">
                Quantidade física de mini salgados. Um combo vendido corresponde a{" "}
                {PASSO_COMBO} unidades físicas quando a composição fecha.
              </p>
            </div>
            {categoriasSaboresEstoque.map((categoria) => (
              <fieldset key={categoria.id} className="space-y-2">
                <legend className="text-sm font-semibold">{categoria.nome}</legend>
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
                          <small className={sabor.produto_id ? "text-emerald-600" : "text-amber-600"}>
                            {sabor.produto_id ? "Vínculo confirmado" : "Vínculo pendente"}
                          </small>
                        </span>
                        <input
                          aria-label={`Quantidade de ${sabor.nome}`}
                          type="number"
                          min={0}
                          step={1}
                          className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm"
                          value={dados.quantidades[sabor.chave] ?? 0}
                          onChange={(e) => alterarQuantidade(sabor.chave, e.target.value)}
                        />
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
          </div>

          <div
            data-testid="totalizador-composicao"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2"
          >
            <b>
              Total: {total} salgados · {total / PASSO_COMBO} combo(s) de {PASSO_COMBO}
            </b>
            <span className={total > 0 && total % PASSO_COMBO === 0 ? "text-emerald-600" : "text-amber-600"}>
              {total > 0 && total % PASSO_COMBO === 0
                ? "Múltiplo de 50 válido"
                : `Deve fechar em múltiplo de ${PASSO_COMBO}`}
            </span>
          </div>

          {(tentouSalvar || mensagem) && (
            <div className="space-y-1" aria-live="polite">
              {validacao.erros.map((erro) => (
                <p key={erro} role="alert" className="text-sm text-red-600">{erro}</p>
              ))}
              {validacao.avisos.map((aviso) => (
                <p key={aviso} role="status" className="flex items-center gap-1 text-sm text-amber-600">
                  <TriangleAlert size={14} aria-hidden /> {aviso}
                </p>
              ))}
              {mensagem && <p role="status" className="text-sm">{mensagem}</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="visual-v01-acao">Salvar rascunho local</Button>
            <Button type="button" variant="outline" onClick={() => setFormAberto(false)}>
              Fechar
            </Button>
            <span className="self-center text-xs text-muted-foreground">
              Ativação operacional bloqueada até a aprovação da migration 0129 e dos vínculos.
            </span>
          </div>
        </form>
      )}
    </PainelVisual>
  );
}
