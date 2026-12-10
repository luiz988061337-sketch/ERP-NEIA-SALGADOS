import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

type TipoOperacao = "recebimento" | "perda" | "fabricacao";
type Pendente = { chave: string; assinatura: string };
type Resposta = { data: unknown; error: unknown };

async function endereco(tipo: TipoOperacao) {
  // A sessão local só separa as chaves do navegador. O banco valida o ator.
  const { data, error } = await supabase.auth.getSession();
  const usuario = data?.session?.user?.id;
  if (error || !usuario || !navigator.locks) {
    throw new Error("A sessão e o armazenamento seguro de operações precisam estar disponíveis.");
  }
  return `neia:estoque:0163:${usuario}:${tipo}`;
}

function lerPendente(endereco: string): Pendente | null {
  const salvo = localStorage.getItem(endereco);
  if (!salvo) return null;
  const registro = JSON.parse(salvo) as Pendente;
  if (!/^[0-9a-f-]{36}$/i.test(registro.chave) || !/^[0-9a-f]{64}$/.test(registro.assinatura)) {
    throw new Error("Não foi possível identificar a operação pendente.");
  }
  return registro;
}

function consultar(tipo: TipoOperacao, chave: string, dados: object | null): Promise<Resposta> {
  return supabase.rpc("operacao_estoque_recuperavel", { p_tipo: tipo, p_chave: chave, p_dados: dados });
}

export async function operarEstoqueRecuperavel<T extends { ok: boolean }>(
  tipo: TipoOperacao, dados: object, ler: (resposta: unknown) => T,
): Promise<T> {
  const escopo = await endereco(tipo);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(dados)));
  const assinatura = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

  return navigator.locks.request(escopo, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error("Já existe uma operação em andamento em outra aba.");
    const pendente = lerPendente(escopo);
    if (pendente && pendente.assinatura !== assinatura) {
      throw new Error("Existe uma operação pendente. Confira o resultado ou reenvie os mesmos dados.");
    }
    const chave = pendente?.chave ?? crypto.randomUUID();
    // Persistir antes da chamada garante que fechar a aba durante o envio não perde a chave.
    if (!pendente) localStorage.setItem(escopo, JSON.stringify({ chave, assinatura }));
    const resposta = await consultar(tipo, chave, dados).catch(() => {
      throw new Error("O banco não confirmou a operação. A chave foi preservada para conferência.");
    });
    if (resposta.error) {
      const erro = resposta.error as { code?: string; message?: string };
      // Uma recusa transacional retornada pelo PostgreSQL confirma que esta
      // operação não foi aplicada. Erros de rede e de gateway conservam a chave.
      if (erro.code === "P0001" && !erro.message?.includes("sem_novo_recibo")) {
        localStorage.removeItem(escopo);
      }
      throw resposta.error;
    }
    const resultado = ler(resposta.data);
    if (resultado.ok) localStorage.removeItem(escopo);
    return resultado;
  });
}

export function useReconciliarEstoque<T extends { ok: boolean }>(
  tipo: TipoOperacao, ler: (resposta: unknown) => T,
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let ativa = true;
    async function reconciliar() {
      const escopo = await endereco(tipo);
      await navigator.locks.request(escopo, async () => {
        if (!ativa) return;
        const pendente = lerPendente(escopo);
        if (!pendente) return;
        const resposta = await consultar(tipo, pendente.chave, null);
        if (!ativa) return;
        if (resposta.error || !resposta.data || !ler(resposta.data).ok) {
          toast.warning("Operação pendente de conferência. Para repetir, use os mesmos dados.");
          return;
        }
        localStorage.removeItem(escopo);
        toast.success("O banco confirmou a operação pendente.");
        void queryClient.invalidateQueries();
      });
    }
    void reconciliar().catch(() => {
      if (ativa) toast.warning("Não foi possível verificar se existe uma operação pendente.");
    });
    return () => { ativa = false; };
  }, [tipo, ler, queryClient]);
}
