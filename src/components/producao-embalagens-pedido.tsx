import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { sugerirCaixas } from "@/lib/cadastro-embalagens";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

type Consulta = {
  versao: 1;
  pode_corrigir: boolean;
  uso: { id: string; consumidas: Record<string, number> } | null;
  embalagens: { id: string; nome: string; saldo: number }[];
};

export function ProducaoEmbalagensPedido({ pedido, preparados, observacoes }: {
  pedido: string;
  preparados: number;
  observacoes: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const envio = useRef<{ chave: string; assinatura: string } | null>(null);
  const consulta = useQuery({
    queryKey: ["embalagens-do-pedido", pedido],
    enabled: aberto,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("consultar_embalagens_pedido", { p_pedido: pedido });
      if (error) throw error;
      const retorno = data as Consulta | null;
      if (retorno?.versao !== 1 || !Array.isArray(retorno.embalagens))
        throw new Error("Contrato de embalagens indisponível.");
      return retorno;
    },
  });
  const dados = consulta.data;
  const caixas = sugerirCaixas(preparados, observacoes);

  async function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!dados || salvando) return;
    const form = new FormData(evento.currentTarget);
    const consumidas = Object.fromEntries(
      dados.embalagens
        .map(({ id }) => [id, Number(form.get(id) ?? 0)] as const)
        .filter(([, quantidade]) => quantidade > 0),
    );
    const motivo = String(form.get("motivo") ?? "").trim();
    if (!Object.keys(consumidas).length && !corrigindo) {
      setMensagem("Informe as embalagens realmente utilizadas.");
      return;
    }
    const corrige = corrigindo ? dados.uso?.id ?? null : null;
    const assinatura = JSON.stringify([consumidas, motivo, corrige]);
    if (envio.current?.assinatura !== assinatura) {
      envio.current = { chave: crypto.randomUUID(), assinatura };
    }
    setSalvando(true);
    setMensagem("");
    try {
      const { data, error } = await supabase.rpc("registrar_embalagens_pedido", {
        p_pedido: pedido,
        p_operacao: envio.current.chave,
        p_consumidas: consumidas,
        p_corrige: corrige,
        p_motivo: motivo || null,
      });
      if (error) {
        setMensagem(String(error.message ?? "").includes("insuficiente")
          ? "Saldo ou lotes insuficientes. Confira o estoque de embalagens."
          : "O banco não confirmou a baixa. Confira os dados antes de repetir.");
        return;
      }
      if ((data as { status?: string } | null)?.status !== "registrado") {
        setMensagem("O banco não confirmou a baixa.");
        return;
      }
      await consulta.refetch();
      envio.current = null;
      setCorrigindo(false);
      setMensagem("Embalagens registradas.");
    } catch {
      setMensagem("O resultado é incerto. Repita com as mesmas quantidades para conferir.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <details className="mt-2 text-xs" onToggle={(e) => setAberto(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">Embalagens utilizadas</summary>
      {preparados > 0 && (
        <p>Sugestão para {preparados} salgados preparados: {caixas.grandes} caixa(s) de 100 e {caixas.pequenas} de 50.</p>
      )}
      {consulta.isPending && aberto && <p>Consultando embalagens.</p>}
      {consulta.isError && <p role="status">Contrato de embalagens indisponível neste ambiente.</p>}
      {dados?.uso && !corrigindo && (
        <>
          <p>
            {Object.entries(dados.uso.consumidas).map(([id, quantidade]) =>
              `${quantidade} × ${dados.embalagens.find((embalagem) => embalagem.id === id)?.nome ?? id}`,
            ).join(", ") || "Baixa corrigida sem embalagens."}
          </p>
          {dados.pode_corrigir && (
            <Button size="sm" variant="outline" onClick={() => setCorrigindo(true)}>Corrigir baixa</Button>
          )}
        </>
      )}
      {dados && (!dados.uso || corrigindo) && (
        <form key={dados.uso?.id ?? "novo"} className="mt-1 space-y-2" onSubmit={registrar}>
          {dados.embalagens.map((embalagem) => (
            <label key={embalagem.id} className="flex items-center gap-2">
              <span className="flex-1">{embalagem.nome} · saldo {embalagem.saldo}</span>
              <input name={embalagem.id} type="number" min={0} max={999999} step={1}
                defaultValue={dados.uso?.consumidas[embalagem.id] ?? ""}
                className="w-16 rounded border border-input bg-background px-1" />
            </label>
          ))}
          {corrigindo && (
            <label className="block">
              Motivo da correção
              <input name="motivo" required maxLength={500}
                className="block w-full rounded border border-input bg-background px-1" />
            </label>
          )}
          <Button size="sm" type="submit" disabled={salvando || !dados.embalagens.length}>
            {corrigindo ? "Confirmar correção" : "Registrar quantidades utilizadas"}
          </Button>
        </form>
      )}
      {mensagem && <p role="status">{mensagem}</p>}
    </details>
  );
}
