import { useState } from "react";
import { Pencil, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { brl } from "@/lib/format";
import { isPromoAtiva } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PainelVisual } from "@/components/admin/visual-v01";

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

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!editando) return;
    const dados = new FormData(evento.currentTarget);
    setSalvando(true);
    const { error } = await supabase
      .from("produtos")
      .update({
        preco_promocional: dados.get("preco_promocional")
          ? Number(dados.get("preco_promocional"))
          : null,
        promo_inicio: String(dados.get("promo_inicio") ?? "") || null,
        promo_fim: String(dados.get("promo_fim") ?? "") || null,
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
    <PainelVisual titulo="Promoções dos produtos" icone={TicketPercent}>
      <p className="text-sm text-muted-foreground">
        Preço promocional, período e ativação dos produtos existentes. Nenhuma campanha nova é
        criada automaticamente.
      </p>
      <div className="overflow-x-auto">
        <table className="visual-v01-tabela min-w-[720px]">
          <thead>
            <tr>
              {["Produto", "Preço atual", "Promocional", "Período", "Situação", "Ação"].map(
                (titulo) => (
                  <th key={titulo}>{titulo}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {produtos.map((produto) => (
              <tr key={produto.id}>
                <td>
                  <b>{produto.nome}</b>
                </td>
                <td>{brl(produto.preco)}</td>
                <td>{produto.preco_promocional ? brl(produto.preco_promocional) : "—"}</td>
                <td>
                  {produto.promo_inicio || produto.promo_fim
                    ? `${produto.promo_inicio?.slice(0, 10) ?? "…"} → ${produto.promo_fim?.slice(0, 10) ?? "…"}`
                    : "Sem período"}
                </td>
                <td>
                  {produto.promo_ativo === false
                    ? "Promoção inativa"
                    : produto.disponivel === false
                      ? "Produto indisponível"
                      : produto.preco_promocional == null
                        ? "Sem preço promocional"
                        : isPromoAtiva(produto)
                          ? "Ativa"
                          : "Configurada — fora do período"}
                </td>
                <td>
                  <Button type="button" variant="outline" onClick={() => setEditando(produto)}>
                    <Pencil size={15} /> Editar
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editando && (
        <form
          key={editando.id}
          onSubmit={salvar}
          className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-4"
          data-testid="formulario-promocao"
        >
          <label className="space-y-1 text-sm">
            <span>Preço promocional</span>
            <Input
              name="preco_promocional"
              type="number"
              min={0}
              step="0.01"
              defaultValue={editando.preco_promocional ?? ""}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Início</span>
            <Input
              name="promo_inicio"
              type="datetime-local"
              defaultValue={editando.promo_inicio?.slice(0, 16) ?? ""}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Fim</span>
            <Input
              name="promo_fim"
              type="datetime-local"
              defaultValue={editando.promo_fim?.slice(0, 16) ?? ""}
            />
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input
              name="promo_ativo"
              type="checkbox"
              defaultChecked={editando.promo_ativo ?? true}
            />{" "}
            Promoção ativa
          </label>
          <div className="flex gap-2 md:col-span-4">
            <Button type="submit" disabled={salvando}>
              Salvar promoção
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </PainelVisual>
  );
}
