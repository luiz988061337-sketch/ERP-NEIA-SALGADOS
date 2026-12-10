import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { logAdmin } from "@/lib/operacao";
import { consumoPorInsumo, custoInformado } from "@/lib/insumos";
import { calcularItemFicha, resumirFicha, rotuloSituacaoFicha } from "@/lib/fichas";
import { ehRpcAusente, necessidadesFicha, registrarVersaoFicha } from "@/lib/persistencia-e02-12-4";
import { ReceitasBaseAdmin } from "@/components/admin/estoque/receitas-base-admin";

const UNIDADES = ["g", "kg", "ml", "l", "un"] as const;

function dinheiro(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(valor)) return "—";
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function FalhaConsulta({
  mensagem,
  onTentar,
  carregando,
}: {
  mensagem: string;
  onTentar: () => void;
  carregando?: boolean;
}) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      <span>{mensagem}</span>
      <Button type="button" size="sm" variant="outline" disabled={carregando} onClick={onTentar}>
        <RefreshCw className={carregando ? "size-4 animate-spin" : "size-4"} aria-hidden />
        Tentar novamente
      </Button>
    </p>
  );
}

/** Aba Fichas: ficha técnica por produto (insumos/un ou por cento, perda). */
export function FichasAdmin() {
  const queryClient = useQueryClient();
  const [produtoId, setProdutoId] = useState("");

  const produtosQuery = useQuery({
    queryKey: ["estoque-produtos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("produtos").select("id, nome").order("nome");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const insumosQuery = useQuery({
    queryKey: ["estoque-insumos-lista"],
    queryFn: async () => {
      const { data, error } = await supabase.from("insumos").select("id, nome, unidade_base").eq("ativo", true).order("nome");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const fichaQuery = useQuery({
    queryKey: ["estoque-ficha", produtoId],
    enabled: !!produtoId,
    queryFn: async () => {
      const { data, error } = await supabase.from("fichas_tecnicas").select("*").eq("produto_id", produtoId).maybeSingle();
      if (error) throw error;
      return (data ?? null) as any;
    },
  });

  const itensQuery = useQuery({
    queryKey: ["estoque-ficha-itens", fichaQuery.data?.id],
    enabled: !!fichaQuery.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ficha_itens")
        .select("*, insumos(nome, unidade_base, custo_medio)")
        .eq("ficha_id", fichaQuery.data.id);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  // Necessidades expandidas (inclui sub-receitas) por 1 unidade do produto.
  const necessidadesQuery = useQuery({
    queryKey: ["estoque-ficha-necessidades", fichaQuery.data?.id],
    enabled: !!fichaQuery.data?.id,
    queryFn: async () => {
      const resultado = await necessidadesFicha(String(fichaQuery.data!.id), 1);
      if (!resultado.ok) throw new Error(resultado.motivo);
      return resultado.valor;
    },
  });

  const produtos = produtosQuery.data;
  const insumos = insumosQuery.data;
  const ficha = fichaQuery.data;
  const itens = itensQuery.data;

  // A consulta da ficha não embute os itens; para o resumo, usamos a ficha
  // com os itens já carregados. Sem itens, o resumo não inventa ingredientes.
  const fichaComItens = useMemo(
    () => (ficha && itens ? { ...ficha, ficha_itens: itens } : ficha),
    [ficha, itens],
  );
  const resumo = useMemo(() => resumirFicha(fichaComItens), [fichaComItens]);
  const custosPorItem = useMemo(
    () => new Map((itens ?? []).map((it: any) => [it.id, calcularItemFicha(it, ficha)])),
    [itens, ficha],
  );
  const nomeInsumo = useMemo(() => new Map((insumos ?? []).map((i: any) => [i.id, i])), [insumos]);

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha-itens"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha-componentes"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-receitas-base"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-receitas-componentes"] });
  }

  /**
   * E02.12.4.2: registra a versão atual da ficha antes de qualquer alteração.
   * A versão anterior nunca é reescrita; sem o banco preparado, a alteração
   * segue com aviso explícito (nada é fingido como gravado).
   */
  async function versionar(motivo: string): Promise<boolean> {
    if (!ficha?.id) return true;
    const resultado = await registrarVersaoFicha(ficha.id, motivo);
    if (!resultado.ok) {
      if (ehRpcAusente(resultado.detalhe)) {
        toast.warning("Versão da ficha não registrada: este banco ainda não tem a rotina de versionamento.");
        return true;
      }
      toast.error("Não foi possível registrar a versão anterior da ficha. Nada foi alterado.");
      return false;
    }
    return true;
  }

  async function garantirFicha(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!produtoId) return;
    const f = new FormData(e.currentTarget);
    const rendimento = Number(f.get("rendimento"));
    if (!(rendimento > 0)) {
      toast.error("Informe o rendimento real da ficha (maior que zero). O padrão 1 não confirma o rendimento.");
      return;
    }
    const body = {
      produto_id: produtoId,
      rendimento,
      perda_pct: Number(f.get("perda_pct") ?? 0) || 0,
      por_cento: f.get("por_cento") === "on",
      obs: String(f.get("obs") ?? ""),
      status_rendimento: String(f.get("status_rendimento") ?? "desconhecido"),
      origem_consumo: String(f.get("origem_consumo") ?? "por_pedido"),
      updated_at: new Date().toISOString(),
    };
    // Ficha existente: a versão anterior é congelada antes da alteração.
    if (ficha?.id && !(await versionar("alteração de parâmetros da ficha"))) return;
    const { error } = ficha?.id
      ? await supabase.from("fichas_tecnicas").update(body).eq("id", ficha.id)
      : await supabase.from("fichas_tecnicas").insert(body);
    if (error) {
      toast.error(`Falha ao salvar ficha: ${error.message}`);
      return;
    }
    void logAdmin("ficha_salva", produtoId.slice(0, 8));
    toast.success("Ficha salva.");
    refresh();
  }

  async function adicionarItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ficha?.id) {
      toast.error("Salve a ficha primeiro.");
      return;
    }
    const f = new FormData(e.currentTarget);
    const insumo_id = String(f.get("insumo_id") ?? "");
    const quantidade = Number(f.get("quantidade") ?? 0);
    const unidade = String(f.get("unidade") ?? "g");
    if (!insumo_id || !(quantidade > 0)) {
      toast.error("Insumo e quantidade válidos.");
      return;
    }
    if ((itens ?? []).some((it: any) => it.insumo_id === insumo_id)) {
      toast.error("Este insumo já está na ficha. Edite a quantidade no cadastro existente.");
      return;
    }
    if (!(await versionar("adição de insumo na ficha"))) return;
    const { error } = await supabase.from("ficha_itens").insert({ ficha_id: ficha.id, insumo_id, quantidade, unidade });
    if (error) {
      toast.error(`Falha ao adicionar: ${error.message}`);
      return;
    }
    (e.target as HTMLFormElement).reset();
    refresh();
  }

  async function removerItem(id: string) {
    if (!window.confirm("Remover este insumo da ficha?")) return;
    if (!(await versionar("remoção de insumo da ficha"))) return;
    const { error } = await supabase.from("ficha_itens").delete().eq("id", id);
    if (error) {
      toast.error(`Falha ao remover: ${error.message}`);
      return;
    }
    refresh();
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl">Ficha técnica por produto</h2>
        <p className="text-xs text-muted-foreground">
          Quanto de cada insumo vai em cada unidade (ou cento) de salgado. Nenhum ingrediente, quantidade ou
          rendimento é criado automaticamente.
        </p>
        <div className="mt-3 max-w-md space-y-1">
          <Label>Produto</Label>
          <select
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Escolha o produto…</option>
            {(produtos ?? []).map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          {produtosQuery.isPending && <p role="status" className="text-xs text-muted-foreground">Carregando produtos…</p>}
          {produtosQuery.isError && (
            <FalhaConsulta
              mensagem="Falha ao carregar os produtos."
              onTentar={() => void produtosQuery.refetch()}
              carregando={produtosQuery.isFetching}
            />
          )}
          {produtosQuery.isSuccess && (produtos ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhum produto cadastrado. Cadastre o produto antes da ficha.</p>
          )}
        </div>
      </section>

      {produtoId && (
        <>
          {fichaQuery.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando ficha…</p>}
          {fichaQuery.isError && (
            <FalhaConsulta
              mensagem="Falha ao carregar a ficha deste produto."
              onTentar={() => void fichaQuery.refetch()}
              carregando={fichaQuery.isFetching}
            />
          )}

          {fichaQuery.isSuccess && (
            <>
              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-display text-xl">Parâmetros</h2>
                <form onSubmit={garantirFicha} className="mt-3 grid gap-3 sm:grid-cols-2" key={ficha?.id ?? "nova"}>
                  <div className="space-y-1">
                    <Label>Rendimento</Label>
                    <Input
                      name="rendimento"
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      defaultValue={ficha?.rendimento ?? ""}
                      placeholder="Ex.: 100"
                    />
                    <p className="text-xs text-muted-foreground">
                      Quantas unidades (ou centos) a ficha produz. {ficha?.rendimento === 1 ? "O valor 1 é apenas o padrão do sistema e não confirma o rendimento real." : ""}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label>Perda (%)</Label>
                    <Input name="perda_pct" type="number" step="any" min="0" max="100" defaultValue={ficha?.perda_pct ?? 0} />
                  </div>
                  <div className="space-y-1">
                    <Label>Observação</Label>
                    <Input name="obs" defaultValue={ficha?.obs ?? ""} />
                  </div>
                  <div className="space-y-1">
                    <Label>Status do rendimento</Label>
                    <select
                      name="status_rendimento"
                      defaultValue={ficha?.status_rendimento ?? "desconhecido"}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="confirmado">confirmado</option>
                      <option value="estimado">estimado</option>
                      <option value="desconhecido">desconhecido</option>
                    </select>
                    <p className="text-xs text-muted-foreground">
                      Rendimento desconhecido não é tratado como confirmado pelo cálculo de custo.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label>Consumo do insumo</Label>
                    <select
                      name="origem_consumo"
                      defaultValue={ficha?.origem_consumo ?? "por_pedido"}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="por_pedido">por_pedido — baixa quando o pedido entra em produção</option>
                      <option value="por_fabricacao">por_fabricacao — baixa no lote fabricado (congelado)</option>
                      <option value="nao_aplicavel">nao_aplicavel — não consome insumo</option>
                    </select>
                    <p className="text-xs text-muted-foreground">
                      Para congelados, use por_fabricacao: a venda, fritura ou forno não baixa o ingrediente
                      de novo. Alterar aqui não movimenta estoque.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="por_cento" defaultChecked={!!ficha?.por_cento} /> Ficha por cento de salgados
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit">Salvar ficha</Button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl">Resumo da ficha</h2>
                  <span className="rounded-full border border-border px-3 py-1 text-xs font-bold">
                    {ficha && itens && !itensQuery.isPending && !itensQuery.isError
                      ? rotuloSituacaoFicha(resumo.situacao)
                      : ficha
                        ? "carregando ingredientes…"
                        : "sem ficha"}
                  </span>
                </div>
                {!ficha && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Nenhuma ficha cadastrada para este produto. Salve os parâmetros acima para criar a ficha.
                  </p>
                )}
                {ficha && itensQuery.isPending && (
                  <p role="status" className="mt-2 text-sm text-muted-foreground">
                    Carregando ingredientes da ficha…
                  </p>
                )}
                {ficha && itensQuery.isError && (
                  <p className="mt-2 text-sm text-[#F5A623]">
                    Resumo indisponível: os ingredientes não carregaram. Tente novamente na lista abaixo.
                  </p>
                )}
                {ficha && itens && !itensQuery.isPending && !itensQuery.isError && (
                  <>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <dt className="text-muted-foreground">Custo dos ingredientes</dt>
                        <dd className="font-semibold">
                          {resumo.temIngredientes ? dinheiro(resumo.custoInsumos) : "Sem ingredientes"}
                          {resumo.itensSemCusto > 0 ? (
                            <span className="block text-xs font-normal text-[#F5A623]">
                              {resumo.itensSemCusto} insumo(s) sem custo — valor parcial
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Perdas</dt>
                        <dd className="font-semibold">{dinheiro(resumo.custoPerdas)}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Rendimento</dt>
                        <dd className="font-semibold">
                          {resumo.rendimento}
                          {resumo.rendimentoPadrao ? (
                            <span className="block text-xs font-normal text-[#F5A623]">padrão — confirmar</span>
                          ) : null}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Ingredientes</dt>
                        <dd className="font-semibold">{itens?.length ?? 0}</dd>
                      </div>
                    </dl>
                    {resumo.pendencias.length > 0 && (
                      <ul className="mt-3 space-y-1 rounded-lg border border-[#F5A623]/40 bg-[#F5A623]/10 px-3 py-2 text-sm">
                        {resumo.pendencias.map((pendencia) => (
                          <li key={pendencia}>• {pendencia}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </section>

              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-display text-xl">Insumos da ficha</h2>
                {itensQuery.isError && (
                  <div className="mt-2">
                    <FalhaConsulta
                      mensagem="Falha ao carregar os ingredientes da ficha."
                      onTentar={() => void itensQuery.refetch()}
                      carregando={itensQuery.isFetching}
                    />
                  </div>
                )}
                {itensQuery.isPending && ficha && <p role="status" className="mt-2 text-sm text-muted-foreground">Carregando ingredientes…</p>}
                <ul className="mt-2 space-y-1 text-sm">
                  {(itens ?? []).map((it: any) => {
                    const ins = nomeInsumo.get(it.insumo_id) as any;
                    const calc = custosPorItem.get(it.id);
                    const p100 = consumoPorInsumo(
                      100,
                      { quantidade: Number(it.quantidade), unidade: it.unidade },
                      Number(ficha?.perda_pct ?? 0),
                      !!ficha?.por_cento,
                      ins?.unidade_base ?? it.unidade,
                    );
                    return (
                      <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1">
                        <span>
                          <b>{it.insumos?.nome ?? it.insumo_id.slice(0, 8)}</b> — {it.quantidade} {it.unidade}
                          {ficha?.por_cento ? "/cento" : "/un"}
                          {p100 != null && ins ? (
                            <span className="text-muted-foreground"> (≈ {p100.toFixed(0)} {ins.unidade_base}/100un)</span>
                          ) : null}
                          <span className="ml-2 font-semibold">
                            {calc?.unidadeIncompativel
                              ? `unidade incompatível com ${ins?.unidade_base ?? "a unidade base"}`
                              : calc?.custo != null
                                ? dinheiro(calc.custo)
                                : "custo não informado"}
                          </span>
                          {calc && !calc.unidadeIncompativel && calc.semCusto ? (
                            <span className="ml-2 text-xs text-[#F5A623]">registre uma compra para informar o custo</span>
                          ) : null}
                        </span>
                        <Button size="sm" variant="ghost" onClick={() => removerItem(it.id)}>
                          Remover
                        </Button>
                      </li>
                    );
                  })}
                  {(itens ?? []).length === 0 && !itensQuery.isPending && !itensQuery.isError && ficha && (
                    <li className="rounded border border-dashed border-border px-2 py-3 text-muted-foreground">
                      Ficha criada, mas sem ingredientes. Nenhum ingrediente foi inventado; adicione os insumos reais abaixo.
                    </li>
                  )}
                  {!ficha && !fichaQuery.isPending && (
                    <li className="text-muted-foreground">Salve a ficha para liberar os ingredientes.</li>
                  )}
                </ul>

                {ficha && (
                  <>
                    {insumosQuery.isError && (
                      <div className="mt-3">
                        <FalhaConsulta
                          mensagem="Falha ao carregar a lista de insumos."
                          onTentar={() => void insumosQuery.refetch()}
                          carregando={insumosQuery.isFetching}
                        />
                      </div>
                    )}
                    {insumosQuery.isSuccess && (insumos ?? []).length === 0 && (
                      <p className="mt-3 rounded-lg border border-[#F5A623]/40 bg-[#F5A623]/10 px-3 py-2 text-sm">
                        Nenhum insumo ativo cadastrado. Cadastre os insumos em Estoque de Insumos antes de montar a ficha.
                      </p>
                    )}
                    <form onSubmit={adicionarItem} className="mt-3 grid gap-3 sm:grid-cols-4">
                      <div className="space-y-1 sm:col-span-2">
                        <Label>Insumo</Label>
                        <select name="insumo_id" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" defaultValue="">
                          <option value="">Escolha…</option>
                          {(insumos ?? []).map((i: any) => (
                            <option key={i.id} value={i.id}>
                              {i.nome} ({i.unidade_base})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label>Qtd</Label>
                        <Input name="quantidade" type="number" step="any" min="0" required />
                      </div>
                      <div className="space-y-1">
                        <Label>Unidade</Label>
                        <select name="unidade" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" defaultValue="g">
                          {UNIDADES.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <Button type="submit" disabled={!insumosQuery.isSuccess || (insumos ?? []).length === 0}>
                          Adicionar insumo
                        </Button>
                      </div>
                    </form>
                  </>
                )}
              </section>
              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-display text-xl">Necessidades por unidade</h2>
                <p className="text-xs text-muted-foreground">
                  Expansão proporcional com sub-receitas e perdas. Insumo sem custo continua listado: custo
                  ausente não é insumo ausente.
                </p>
                {necessidadesQuery.isError && (
                  <p className="mt-2 text-sm text-[#F5A623]">
                    Necessidades indisponíveis neste banco (rotina de receitas-base ainda não aplicada).
                  </p>
                )}
                {necessidadesQuery.isPending && <p role="status" className="mt-2 text-sm text-muted-foreground">Calculando…</p>}
                {necessidadesQuery.data && (
                  <ul className="mt-2 space-y-1 text-sm">
                    {necessidadesQuery.data.necessidades.map((necessidade) => {
                      const insumo = (insumos ?? []).find((i: any) => i.id === necessidade.insumoId) as any;
                      const semCusto = !custoInformado(Number(insumo?.custo_medio ?? 0));
                      return (
                        <li key={necessidade.insumoId} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1">
                          <span>
                            <b>{insumo?.nome ?? necessidade.insumoId.slice(0, 8)}</b> — {necessidade.quantidadeBase}{" "}
                            {insumo?.unidade_base ?? ""} por unidade
                          </span>
                          <span className="text-muted-foreground">
                            {necessidade.status !== "ok"
                              ? `pendência: ${necessidade.status}`
                              : semCusto
                                ? "sem custo informado"
                                : "custo informado"}
                          </span>
                        </li>
                      );
                    })}
                    {necessidadesQuery.data.necessidades.length === 0 && (
                      <li className="rounded border border-dashed border-border px-2 py-2 text-muted-foreground">
                        Ficha sem insumos expandidos: o custo permanece desconhecido, nunca zero.
                      </li>
                    )}
                  </ul>
                )}
              </section>

              <ReceitasBaseAdmin ficha={ficha ? { id: String(ficha.id), produto_id: String(ficha.produto_id) } : null} />
            </>
          )}
        </>
      )}
    </div>
  );
}
