import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Layers, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { logAdmin } from "@/lib/operacao";
import { ehRpcAusente } from "@/lib/persistencia-e02-12-4";

/**
 * E02.12.4.2 — cadastro reutilizável de receitas-base (massas, recheios e
 * complementos) e vínculo com a ficha técnica.
 *
 * Regras preservadas:
 *  * nenhuma receita é inventada: o cadastro nasce vazio e é criado pela
 *    operação;
 *  * rendimento e status são explícitos (`confirmado`, `estimado`,
 *    `desconhecido`); desconhecido nunca vira 1 confirmado;
 *  * componentes são insumo OU sub-receita (o banco recusa ciclo);
 *  * antes de mexer na ficha, a versão anterior é registrada (histórico);
 *  * custo ausente não bloqueia o cadastro: o componente continua salvo e a
 *    necessidade aparece como "sem custo", nunca como zero.
 */

const UNIDADES = ["g", "kg", "ml", "l", "un"] as const;
const TIPOS_RECEITA = ["massa", "recheio", "cobertura", "outro"] as const;
const STATUS_RENDIMENTO = ["confirmado", "estimado", "desconhecido"] as const;

type Receita = {
  id: string;
  nome: string;
  tipo: string;
  rendimento: number;
  unidade_rendimento: string;
  status_rendimento: string;
  perda_pct: number;
  ativo: boolean;
  versao_atual: number;
};

type Componente = {
  id: string;
  receita_id: string;
  tipo_componente: "insumo" | "receita";
  insumo_id: string | null;
  componente_receita_id: string | null;
  quantidade: number;
  unidade: string;
};

function rotuloStatus(status: string): string {
  if (status === "confirmado") return "confirmado";
  if (status === "estimado") return "estimado";
  return "desconhecido";
}

export function ReceitasBaseAdmin({
  ficha,
}: {
  ficha?: { id: string; produto_id: string; versao_atual: number } | null;
}) {
  const queryClient = useQueryClient();
  const [receitaAberta, setReceitaAberta] = useState<string | null>(null);

  const receitasQuery = useQuery({
    queryKey: ["estoque-receitas-base"],
    queryFn: async () => {
      const { data, error } = await supabase.from("receitas_base").select("*").order("nome");
      if (error) throw error;
      return (data ?? []) as Receita[];
    },
  });

  const componentesQuery = useQuery({
    queryKey: ["estoque-receitas-componentes", receitasQuery.data?.map((r) => r.id).join(",")],
    enabled: !!receitasQuery.data?.length,
    queryFn: async () => {
      const { data, error } = await supabase.from("receita_componentes").select("*");
      if (error) throw error;
      return (data ?? []) as Componente[];
    },
  });

  const insumosQuery = useQuery({
    queryKey: ["estoque-insumos-lista"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("insumos")
        .select("id, nome, unidade_base")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as { id: string; nome: string; unidade_base: string }[];
    },
  });

  const fichaComponentesQuery = useQuery({
    queryKey: ["estoque-ficha-componentes", ficha?.id],
    enabled: !!ficha?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ficha_componentes")
        .select("*")
        .eq("ficha_id", ficha!.id);
      if (error) throw error;
      return (data ?? []) as (Componente & { receita_id: string | null; origem: string })[];
    },
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["estoque-receitas-base"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-receitas-componentes"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha-componentes"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha"] });
    queryClient.invalidateQueries({ queryKey: ["estoque-ficha-itens"] });
  }

  async function editarFicha(acao: string, dados: object, motivo: string) {
    if (!ficha?.id) return false;
    const { data, error } = await supabase.rpc("editar_ficha_versionada", {
      p_ficha_id: ficha.id, p_versao: ficha.versao_atual, p_acao: acao, p_dados: dados, p_motivo: motivo,
    });
    if (error || !data) {
      toast.error("Alteração da ficha não confirmada. Recarregue a ficha antes de tentar novamente.");
      refresh();
      return false;
    }
    return true;
  }
  async function criarReceita(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const nome = String(f.get("nome") ?? "").trim();
    const rendimento = Number(f.get("rendimento") ?? 0);
    if (nome.length < 2) {
      toast.error("Informe o nome da receita-base.");
      return;
    }
    if (!(rendimento > 0)) {
      toast.error("Informe o rendimento (maior que zero). O valor 1 não confirma rendimento real.");
      return;
    }
    const { data, error } = await supabase.from("receitas_base").insert({
      nome,
      tipo: String(f.get("tipo") ?? "massa"),
      rendimento,
      unidade_rendimento: String(f.get("unidade_rendimento") ?? "un"),
      status_rendimento: String(f.get("status_rendimento") ?? "desconhecido"),
      perda_pct: Number(f.get("perda_pct") ?? 0) || 0,
      observacao: String(f.get("observacao") ?? ""),
    }).select("id").single();
    if (error || !data?.id) {
      toast.error(`Falha ao criar a receita-base: ${error?.message ?? "gravação não confirmada"}`);
      return;
    }
    void logAdmin("receita_base_criada", nome);
    toast.success("Receita-base criada. Adicione os componentes.");
    form.reset();
    refresh();
  }

  async function adicionarComponente(e: React.FormEvent<HTMLFormElement>, receitaId: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const tipo = String(f.get("tipo_componente") ?? "insumo");
    const quantidade = Number(f.get("quantidade") ?? 0);
    const unidade = String(f.get("unidade") ?? "g");
    if (!(quantidade > 0)) {
      toast.error("Quantidade válida (maior que zero).");
      return;
    }
    const corpo =
      tipo === "insumo"
        ? {
            receita_id: receitaId,
            tipo_componente: "insumo",
            insumo_id: String(f.get("insumo_id") ?? "") || null,
            componente_receita_id: null,
            quantidade,
            unidade,
          }
        : {
            receita_id: receitaId,
            tipo_componente: "receita",
            insumo_id: null,
            componente_receita_id: String(f.get("componente_receita_id") ?? "") || null,
            quantidade,
            unidade,
          };
    if (!corpo.insumo_id && !corpo.componente_receita_id) {
      toast.error("Escolha o insumo ou a sub-receita do componente.");
      return;
    }
    const receita = receitasQuery.data?.find((item) => item.id === receitaId);
    if (!receita) return;
    const { data, error } = await supabase.rpc("editar_componente_receita_versionada", {
      p_receita_id: receita.id, p_versao: receita.versao_atual, p_acao: "adicionar", p_dados: corpo,
    });
    if (error || !data) {
      toast.error(
        /ciclo/i.test(error?.message ?? "")
          ? "O banco recusou: essa receita criaria um ciclo de dependência."
          : `Falha ao adicionar componente: ${error?.message ?? "gravação não confirmada"}`,
      );
      return;
    }
    toast.success("Componente adicionado.");
    form.reset();
    refresh();
  }

  async function removerComponente(id: string, receitaId: string) {
    if (!window.confirm("Remover este componente da receita-base?")) return;
    const receita = receitasQuery.data?.find((item) => item.id === receitaId);
    if (!receita) return;
    const { data, error } = await supabase.rpc("editar_componente_receita_versionada", {
      p_receita_id: receita.id, p_versao: receita.versao_atual, p_acao: "remover", p_dados: { id },
    });
    if (error || !data) {
      refresh();
      toast.error(`Falha ao remover: ${error?.message ?? "gravação não confirmada"}`);
      return;
    }
    toast.success("Componente removido.");
    refresh();
  }

  async function vincularReceitaNaFicha(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ficha?.id) {
      toast.error("Salve a ficha do produto antes de vincular uma receita-base.");
      return;
    }
    const form = e.currentTarget;
    const f = new FormData(form);
    const receitaId = String(f.get("receita_id") ?? "");
    const quantidade = Number(f.get("quantidade") ?? 0);
    const unidade = String(f.get("unidade") ?? "g");
    if (!receitaId || !(quantidade > 0)) {
      toast.error("Escolha a receita-base e a quantidade por unidade.");
      return;
    }
    if (!(await editarFicha("vincular_receita", { receita_id: receitaId, quantidade, unidade }, "vínculo de receita-base"))) return;
    toast.success("Receita-base vinculada à ficha. O consumo proporcional passa a valer.");
    form.reset();
    refresh();
  }

  async function removerComponenteFicha(id: string) {
    if (!window.confirm("Remover este componente da ficha?")) return;
    if (!(await editarFicha("remover_componente", { id }, "remoção de componente da ficha"))) return;
    toast.success("Componente removido da ficha.");
    refresh();
  }

  const receitas = receitasQuery.data ?? [];
  const componentes = componentesQuery.data ?? [];
  const insumos = insumosQuery.data ?? [];
  const componentesFicha = fichaComponentesQuery.data ?? [];
  const indisponivel = receitasQuery.isError && ehRpcAusente(receitasQuery.error);

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">Receitas-base reutilizáveis</h2>
        <span className="rounded-full border border-border px-3 py-1 text-xs font-bold">
          {receitasQuery.isPending ? "carregando…" : `${receitas.length} receitas`}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Massas, recheios e complementos usados por vários produtos. Cada produto consome a mesma
        receita de forma proporcional; o ciclo entre receitas é recusado pelo banco.
      </p>

      {receitasQuery.isError && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
        >
          {indisponivel
            ? "Receitas-base indisponíveis: este banco ainda não tem a migration 0156 aplicada."
            : `Falha ao carregar as receitas-base: ${(receitasQuery.error as { message?: string })?.message ?? "erro"}`}
        </p>
      )}

      {!receitasQuery.isError && (
        <>
          <form onSubmit={criarReceita} className="mt-3 grid gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nome da receita</Label>
              <Input name="nome" placeholder="Ex.: massa de coxinha" required />
            </div>
            <div className="space-y-1">
              <Label>Tipo</Label>
              <select
                name="tipo"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue="massa"
              >
                {TIPOS_RECEITA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Status do rendimento</Label>
              <select
                name="status_rendimento"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue="desconhecido"
              >
                {STATUS_RENDIMENTO.map((s) => (
                  <option key={s} value={s}>
                    {rotuloStatus(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Rendimento</Label>
              <Input name="rendimento" type="number" step="any" min="0.001" required />
            </div>
            <div className="space-y-1">
              <Label>Unidade do rendimento</Label>
              <select
                name="unidade_rendimento"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                defaultValue="un"
              >
                {UNIDADES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Perda (%)</Label>
              <Input name="perda_pct" type="number" step="any" min="0" max="100" defaultValue="0" />
            </div>
            <div className="space-y-1">
              <Label>Observação</Label>
              <Input name="observacao" />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit" size="sm">
                <Plus size={15} aria-hidden /> Criar receita-base
              </Button>
            </div>
          </form>

          <ul className="mt-3 space-y-2">
            {receitas.map((receita) => {
              const daReceita = componentes.filter((c) => c.receita_id === receita.id);
              const aberta = receitaAberta === receita.id;
              return (
                <li key={receita.id} className="rounded border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <b>{receita.nome}</b> — {receita.tipo} · rendimento {receita.rendimento}{" "}
                      {receita.unidade_rendimento} ·
                      <span className="ml-1 text-muted-foreground">
                        {rotuloStatus(receita.status_rendimento)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setReceitaAberta(aberta ? null : receita.id)}
                    >
                      <Layers size={14} aria-hidden /> {aberta ? "Fechar" : "Componentes"}
                    </Button>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm">
                    {daReceita.map((componente) => {
                      const insumo = insumos.find((i) => i.id === componente.insumo_id);
                      const sub = receitas.find((r) => r.id === componente.componente_receita_id);
                      return (
                        <li
                          key={componente.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1"
                        >
                          <span>
                            {componente.tipo_componente === "insumo"
                              ? `${insumo?.nome ?? componente.insumo_id?.slice(0, 8) ?? "insumo"}`
                              : `receita: ${sub?.nome ?? componente.componente_receita_id?.slice(0, 8) ?? "sub-receita"}`}
                            {" — "}
                            {componente.quantidade} {componente.unidade}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void removerComponente(componente.id, componente.receita_id)}
                          >
                            <Trash2 size={14} aria-hidden /> Remover
                          </Button>
                        </li>
                      );
                    })}
                    {daReceita.length === 0 && (
                      <li className="rounded border border-dashed border-border px-2 py-2 text-muted-foreground">
                        Sem componentes. A receita pode ser salva assim; o custo fica desconhecido
                        até os componentes existirem.
                      </li>
                    )}
                  </ul>
                  {aberta && (
                    <form
                      onSubmit={(e) => void adicionarComponente(e, receita.id)}
                      className="mt-2 grid gap-2 sm:grid-cols-4"
                    >
                      <div className="space-y-1">
                        <Label>Componente</Label>
                        <select
                          name="tipo_componente"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          defaultValue="insumo"
                        >
                          <option value="insumo">insumo</option>
                          <option value="receita">sub-receita</option>
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label>Insumo ou receita</Label>
                        <select
                          name="insumo_id"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          defaultValue=""
                        >
                          <option value="">— insumo —</option>
                          {insumos.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.nome} ({i.unidade_base})
                            </option>
                          ))}
                        </select>
                        <select
                          name="componente_receita_id"
                          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          defaultValue=""
                        >
                          <option value="">— sub-receita —</option>
                          {receitas
                            .filter((r) => r.id !== receita.id)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.nome}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label>Quantidade</Label>
                        <Input name="quantidade" type="number" step="any" min="0" required />
                      </div>
                      <div className="space-y-1">
                        <Label>Unidade</Label>
                        <select
                          name="unidade"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          defaultValue="g"
                        >
                          {UNIDADES.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <Button type="submit" size="sm">
                          Adicionar componente
                        </Button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
            {receitas.length === 0 && !receitasQuery.isPending && (
              <li className="rounded border border-dashed border-border px-2 py-3 text-muted-foreground">
                Nenhuma receita-base cadastrada. As fichas continuam funcionando com insumos
                diretos.
              </li>
            )}
          </ul>

          {ficha && (
            <div className="mt-4 rounded border border-border p-3">
              <h3 className="font-display text-lg">Receitas desta ficha</h3>
              <p className="text-xs text-muted-foreground">
                Vincular a mesma receita-base a vários produtos mantém o consumo proporcional e
                rastreável.
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {componentesFicha.map((componente) => {
                  const receita = receitas.find((r) => r.id === componente.receita_id);
                  if (!receita) return null;
                  return (
                    <li
                      key={componente.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1"
                    >
                      <span>
                        receita.nome — {componente.quantidade} {componente.unidade} por unidade do
                        produto
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void removerComponenteFicha(componente.id)}
                      >
                        <Trash2 size={14} aria-hidden /> Remover
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <form onSubmit={vincularReceitaNaFicha} className="mt-2 grid gap-2 sm:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <Label>Receita-base</Label>
                  <select
                    name="receita_id"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    defaultValue=""
                  >
                    <option value="">Escolha…</option>
                    {receitas.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Quantidade</Label>
                  <Input name="quantidade" type="number" step="any" min="0" required />
                </div>
                <div className="space-y-1">
                  <Label>Unidade</Label>
                  <select
                    name="unidade"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    defaultValue="g"
                  >
                    {UNIDADES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <Button type="submit" size="sm">
                    Vincular à ficha
                  </Button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </section>
  );
}
