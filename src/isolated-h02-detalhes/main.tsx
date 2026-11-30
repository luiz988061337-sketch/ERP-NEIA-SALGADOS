/**
 * Banco de ensaio LOCAL do modal “Detalhes do pedido” da H02. Usa o componente
 * real DetalhesPedidoH02 e o DialogContent oficial, com ledger/sessão fictícios.
 * Não faz rede, não registra pedidos e não faz parte do build publicado.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DetalhesPedidoH02, situacaoH02 } from "@/components/admin/pedidos-h02-detalhes";
import type { PedidoH02 } from "@/lib/pedidos-h02";
import "../styles.css";
import "../erp-dark.css";
import "../components/admin/dashboard-a01.css";
import "../components/admin/pedidos-h02.css";

document.documentElement.classList.add("erp-admin");
document.body.classList.add("erp-admin");

const pedido = {
  id: "pedido-h02-layout",
  numero: 2147000302,
  cliente_nome: "Maria Aparecida de Souza",
  telefone: "(11) 98888-7777",
  status: "recebido",
  tipo_entrega: "entrega",
  endereco: "Rua das Acácias, 123, apartamento 42, bloco B",
  bairro: "Jardim das Flores",
  cidade: "São Paulo",
  cep: "05555-123",
  complemento: "Portão verde, interfone 42",
  referencia: "Próximo à padaria",
  observacoes: "Separar caixas [Troco para R$ 150,00]",
  subtotal: 84.9,
  desconto: 0,
  taxa_entrega: 10,
  total: 94.9,
  forma_pagamento: "pix",
  pagamento_status: "pago",
  pagamento_modalidade: "online",
  pagamento_em: "2026-11-30T14:32:00-03:00",
  created_at: "2026-11-30T14:20:00-03:00",
  producao_status: "aguardando",
  pedido_itens: [
    {
      id: "item-1",
      nome: "Kit Reunião",
      quantidade: 1,
      preco_unitario: 84.9,
      pedido_item_componentes: [],
    },
  ],
} as unknown as PedidoH02;

function BancoDeEnsaio() {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Dialog open>
        <DialogContent className="neia-a01-dialogo h02-dialogo h02-dialogo-detalhes">
          <DialogHeader>
            <DialogTitle>Detalhes do pedido #{pedido.numero}</DialogTitle>
            <DialogDescription>
              {pedido.cliente_nome} · {situacaoH02(pedido)}
            </DialogDescription>
          </DialogHeader>
          <DetalhesPedidoH02
            pedido={pedido}
            produtos={new Map()}
            somenteLeitura={false}
            papeis={["admin"]}
          />
          <div className="h02-acoes">
            <button type="button" className="h02-botao h02-perigo">Cancelar pedido</button>
            <button type="button" className="h02-botao">
              <Printer size={17} aria-hidden /> Imprimir comanda
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </QueryClientProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BancoDeEnsaio />
  </StrictMode>,
);
