import { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Pencil,
  SearchX,
  TicketPercent,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { brl } from "@/lib/format";
import { isPromoAtiva } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

type ProdutoPromocao = {
  id: string;
  nome: string;
  preco: number;
  preco_promocional?: number | null;
  promo_inicio?: string | null;
  promo_fim?: string | null;
  promo_ativo?: boolean | null;
  disponivel?: boolean | null;
};

type SituacaoPromocao = "ativa" | "fora" | "inativa" | "sem-preco" | "invalida" | "indisponivel";

function situacaoPromocao(produto: ProdutoPromocao): SituacaoPromocao {
  if (produto.promo_ativo === false) return "inativa";
  if (produto.disponivel === false) return "indisponivel";
  if (produto.preco_promocional == null) return "sem-preco";
  const promo = Number(produto.preco_promocional);
  const cheio = Number(produto.preco);
  // Preço zerado, negativo ou que não representa desconto não é promoção válida.
  if (!Number.isFinite(promo) || promo <= 0 || (cheio > 0 && promo >= cheio)) return "invalida";
  return isPromoAtiva(produto) ? "ativa" : "fora";
}

const ROTULO_SITUACAO: Record<SituacaoPromocao, string> = {
  ativa: "Ativa",
  fora: "Fora do período",
  inativa: "Promoção inativa",
  "sem-preco": "Sem preço promocional",
  invalida: "Preço promocional inválido",
  indisponivel: "Produto indisponível",
};

const TOM_SITUACAO: Record<SituacaoPromocao, "verde" | "ouro" | "cinza" | "vermelho"> = {
  ativa: "verde",
  fora: "ouro",
  inativa: "cinza",
  "sem-preco": "cinza",
  invalida: "vermelho",
  indisponivel: "vermelho",
};

/** Gerencia somente os campos promocionais já existentes, sem novas campanhas. */
export function PromocoesComerciaisAdmin({
  produtos,
  onChange,
}: {
  produtos: ProdutoPromocao[];
  onChange: () => void;
}) {
  const [editando, setEditando] = useState<ProdutoPromocao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | SituacaoPromocao>("todas");

  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const filtrados = useMemo(
    () =>
      produtos.filter(
        (produto) =>
          (!termo || produto.nome.toLocaleLowerCase("pt-BR").includes(termo)) &&
          (filtro === "todas" || situacaoPromocao(produto) === filtro),
      ),
    [produtos, termo, filtro],
  );
  const paginacao = usePaginacao(filtrados, 10);

  const ativas = produtos.filter((produto) => situacaoPromocao(produto) === "ativa").length;
  const configuradas = produtos.filter(
    (produto) =>
      produto.preco_promocional != null && situacaoPromocao(produto) !== "invalida",
  ).length;
  const fora = produtos.filter((produto) => situacaoPromocao(produto) === "fora").length;
  const invalidas = produtos.filter((produto) => situacaoPromocao(produto) === "invalida").length;
  const semPromocao = produtos.length - configuradas - invalidas;

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!editando) return;
    const dados = new FormData(evento.currentTarget);
    const precoPromocional = dados.get("preco_promocional")
      ? Number(dados.get("preco_promocional"))
      : null;
    const precoCheio = Number(editando.preco);
    if (
      precoPromocional !== null &&
      (!Number.isFinite(precoPromocional) ||
        precoPromocional <= 0 ||
        (precoCheio > 0 && precoPromocional >= precoCheio))
    ) {
      toast.error("Informe um preço promocional positivo e menor que o preço cheio.");
      return;
    }
    const inicio = String(dados.get("promo_inicio") ?? "") || null;
    const fim = String(dados.get("promo_fim") ?? "") || null;
    if (inicio && fim && inicio > fim) {
      toast.error("O início da promoção deve ser anterior ao fim.");
      return;
    }
    setSalvando(true);
    const { error } = await supabase
      .from("produtos")
      .update({
        preco_promocional: precoPromocional,
        promo_inicio: inicio,
        promo_fim: fim,
        promo_ativo: dados.get("promo_ativo") === "on",
      })
      .eq("id", editando.id);
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar a promoção.");
      return;
    }
    toast.success("Promoção atualizada nos canais que usam este produto.");
    setEditando(null);
    onChange();
  }

  return (
    <div className="e02-7-empilhado" data-testid="promocoes-admin">
      <div className="e02-7-kpis">
        <IndicadorE02
          icone={TicketPercent}
          rotulo="Promoções ativas"
          valor={ativas}
          detalhe="Dentro do período e disponíveis"
          tom="verde"
        />
        <IndicadorE02
          icone={CheckCircle2}
          rotulo="Com preço promocional válido"
          valor={configuradas}
          detalhe={`${produtos.length} produtos no catálogo`}
          tom="ouro"
        />
        <IndicadorE02
          icone={TriangleAlert}
          rotulo="Preço promocional inválido"
          valor={invalidas}
          detalhe="Zerado, negativo ou sem desconto"
          tom="vermelho"
        />
        <IndicadorE02
          icone={CalendarClock}
          rotulo="Fora do período"
          valor={fora}
          detalhe="Configuradas, mas não válidas agora"
          tom="azul"
        />
        <IndicadorE02
          icone={XCircle}
          rotulo="Sem promoção"
          valor={semPromocao}
          detalhe="Preço cheio nos canais"
          tom="cinza"
        />
      </div>

      <div className="e02-7-grade">
        <PainelE02
          icone={TicketPercent}
          titulo={`Promoções dos produtos (${filtrados.length})`}
          descricao="Preço promocional, período e ativação dos produtos existentes. Nenhuma campanha nova é criada automaticamente."
        >
          <div className="e02-7-empilhado">
            <BarraFiltrosE02>
              <BuscaE02
                valor={busca}
                onChange={setBusca}
                placeholder="Buscar produto em promoção…"
                ariaLabel="Buscar produto em promoção"
              />
              <CampoE02 rotulo="Situação">
                <SelectE02
                  aria-label="Filtrar promoções por situação"
                  value={filtro}
                  onChange={(evento) =>
                    setFiltro(evento.target.value as "todas" | SituacaoPromocao)
                  }
                >
                  <option value="todas">Todas as situações</option>
                  <option value="ativa">Ativas</option>
                  <option value="fora">Fora do período</option>
                  <option value="inativa">Promoção inativa</option>
                  <option value="sem-preco">Sem preço promocional</option>
                  <option value="invalida">Preço promocional inválido</option>
                  <option value="indisponivel">Produto indisponível</option>
                </SelectE02>
              </CampoE02>
            </BarraFiltrosE02>

            {paginacao.total ? (
              <>
                <div className="e02-7-tabela-rolagem">
                  <table className="e02-7-tabela" style={{ minWidth: 760 }}>
                    <thead>
                      <tr>
                        <th scope="col">Produto</th>
                        <th scope="col" className="num">
                          Preço atual
                        </th>
                        <th scope="col" className="num">
                          Promocional
                        </th>
                        <th scope="col">Período</th>
                        <th scope="col">Situação</th>
                        <th scope="col">Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginacao.visiveis.map((produto) => {
                        const situacao = situacaoPromocao(produto);
                        return (
                          <tr
                            key={produto.id}
                            data-selecionado={editando?.id === produto.id ? "true" : undefined}
                          >
                            <td>
                              <div className="e02-7-nome">
                                <span className="e02-7-avatar">
                                  <TicketPercent size={16} aria-hidden />
                                </span>
                                <div>
                                  <strong>{produto.nome}</strong>
                                  <small>
                                    {produto.disponivel === false
                                      ? "Fora de venda"
                                      : "Disponível para venda"}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td className="num">{brl(produto.preco)}</td>
                            <td className="num">
                              {produto.preco_promocional ? (
                                situacao === "invalida" ? (
                                  <b className="e02-7-vermelho">
                                    {brl(produto.preco_promocional)}
                                  </b>
                                ) : (
                                  <b className="e02-7-verde">{brl(produto.preco_promocional)}</b>
                                )
                              ) : (
                                <span className="e02-7-suave">—</span>
                              )}
                            </td>
                            <td className="e02-7-suave">
                              {produto.promo_inicio || produto.promo_fim
                                ? `${produto.promo_inicio?.slice(0, 10) ?? "…"} → ${produto.promo_fim?.slice(0, 10) ?? "…"}`
                                : "Sem período"}
                            </td>
                            <td>
                              <SeloE02
                                tom={TOM_SITUACAO[situacao]}
                                icone={
                                  situacao === "ativa"
                                    ? CheckCircle2
                                    : situacao === "indisponivel"
                                      ? TriangleAlert
                                      : CalendarClock
                                }
                              >
                                {ROTULO_SITUACAO[situacao]}
                              </SeloE02>
                            </td>
                            <td>
                              <Button
                                type="button"
                                variant="outline"
                                className="e02-7-btn e02-7-btn-mini"
                                onClick={() => setEditando(produto)}
                              >
                                <Pencil size={14} aria-hidden /> Editar
                              </Button>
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
                  rotulo="produtos encontrados"
                />
              </>
            ) : (
              <VazioE02>
                <SearchX size={22} aria-hidden /> Nenhum produto corresponde aos filtros.
              </VazioE02>
            )}
          </div>
        </PainelE02>

        <aside className="e02-7-detalhe">
          <PainelE02
            icone={Pencil}
            titulo={editando ? `Editar promoção · ${editando.nome}` : "Editar promoção"}
            descricao="Somente os campos promocionais já existentes neste produto."
          >
            {editando ? (
              <div className="e02-7-empilhado">
                <DetalheCabecalhoE02
                  titulo={editando.nome}
                  subtitulo="A alteração vale apenas para este produto existente."
                  avatar={<TicketPercent size={28} aria-hidden />}
                  selos={
                    <SeloE02 tom={TOM_SITUACAO[situacaoPromocao(editando)]}>
                      {ROTULO_SITUACAO[situacaoPromocao(editando)]}
                    </SeloE02>
                  }
                />
                <ListaInfoE02
                  itens={[
                    ["Preço cheio", brl(editando.preco)],
                    [
                      "Promocional atual",
                      editando.preco_promocional ? brl(editando.preco_promocional) : "—",
                    ],
                    [
                      "Desconto",
                      editando.preco_promocional && editando.preco > 0
                        ? `${Math.round((1 - editando.preco_promocional / editando.preco) * 100)}%`
                        : "—",
                    ],
                  ]}
                />
                <form
                  key={editando.id}
                  onSubmit={salvar}
                  className="e02-7-form"
                  data-testid="formulario-promocao"
                >
                  <label>
                    <span>Preço promocional</span>
                    <Input
                      name="preco_promocional"
                      type="number"
                      min={0.01}
                      step="0.01"
                      defaultValue={editando.preco_promocional ?? ""}
                    />
                    <small className="e02-7-suave">
                      Deve ser positivo e menor que o preço cheio ({brl(editando.preco)}).
                    </small>
                  </label>
                  <label>
                    <span>Início</span>
                    <Input
                      name="promo_inicio"
                      type="datetime-local"
                      defaultValue={editando.promo_inicio?.slice(0, 16) ?? ""}
                    />
                  </label>
                  <label>
                    <span>Fim</span>
                    <Input
                      name="promo_fim"
                      type="datetime-local"
                      defaultValue={editando.promo_fim?.slice(0, 16) ?? ""}
                    />
                  </label>
                  <label className="e02-7-check">
                    <input
                      name="promo_ativo"
                      type="checkbox"
                      defaultChecked={editando.promo_ativo ?? true}
                    />{" "}
                    Promoção ativa
                  </label>
                  <div className="e02-7-form-acoes">
                    <Button type="submit" className="e02-7-btn e02-7-btn-ouro" disabled={salvando}>
                      Salvar promoção
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setEditando(null)}>
                      Cancelar
                    </Button>
                  </div>
                </form>
                <SecaoDetalheE02 icone={TicketPercent} titulo="Como a promoção é aplicada">
                  <p className="e02-7-texto-apoio">
                    A situação exibida usa a regra canônica <code>isPromoAtiva</code>. Nenhuma
                    campanha nova é criada automaticamente e os canais que usam este produto passam
                    a refletir o preço salvo.
                  </p>
                </SecaoDetalheE02>
              </div>
            ) : (
              <VazioE02>
                Selecione “Editar” em um produto para configurar preço promocional, período e
                ativação.
              </VazioE02>
            )}
          </PainelE02>
        </aside>
      </div>
    </div>
  );
}
