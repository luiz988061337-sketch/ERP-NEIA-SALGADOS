import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

export function ProducaoBebidasKit({ pedido, bebidas }: {
  pedido: string;
  bebidas: readonly { nome: string; quantidade: number }[];
}) {
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const tentativa = useRef<string | undefined>(undefined);
  const conferencia = useQuery({
    queryKey: ["kit-conferencia-bebidas", pedido],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("kit_conferencia_bebidas")
        .select("pedido_id").eq("pedido_id", pedido).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  async function confirmar() {
    if (salvando || conferencia.data !== false) return;
    setSalvando(true);
    tentativa.current ??= crypto.randomUUID();
    try {
      const { data, error } = await supabase.rpc("conferir_bebidas_kit", {
        p_pedido: pedido,
        p_operacao: tentativa.current,
      });
      const status = (data as { status?: string } | null)?.status;
      if (error || (status !== "conferido" && status !== "ja_conferido")) {
        setMensagem("A baixa das bebidas não foi confirmada. Confira a reserva e tente novamente.");
        return;
      }
      setMensagem("");
      await conferencia.refetch();
    } catch {
      setMensagem("O resultado da conferência é incerto. Repita para verificar a mesma operação.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mt-1.5 space-y-1 text-xs text-[#F4F1EA]">
      <ul aria-label="Bebidas para separar e conferir">
        {bebidas.map((bebida, indice) => (
          <li key={`${bebida.nome}:${indice}`}>Separar e conferir {bebida.quantidade} × {bebida.nome}</li>
        ))}
      </ul>
      {conferencia.data === true && <p role="status">Bebidas conferidas.</p>}
      {conferencia.data === false && <Button size="sm" variant="outline" disabled={salvando} onClick={confirmar}>Confirmar bebidas separadas</Button>}
      {conferencia.isError && <p role="status">Contrato de conferência de bebidas indisponível.</p>}
      {mensagem && <p role="status">{mensagem}</p>}
    </div>
  );
}
