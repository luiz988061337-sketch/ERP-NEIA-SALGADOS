import { limitePrometido } from "@/lib/prazo-pedido";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { DarkTable, DarkTableRow } from "@/components/admin/erp-ui";
import { EditarObservacoesPedido } from "@/components/editar-observacoes-pedido";
import { NotasAdmin } from "@/components/pedido-notas";
import { RecebimentosPedido, useRecebimentosPedido } from "@/components/recebimentos-pedido";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import {
  brl,
  PAGAMENTO_LABEL,
  PAGAMENTO_STATUS_LABEL,
  PROD_LABEL,
  statusLabel,
} from "@/lib/format";
import { entradaJanelaProducao } from "@/lib/motor-producao";
import {
  grupoH02,
  trocoSolicitadoH02,
  rotuloQuantidadePedido,
  unidadesSalgadosH02,
  type PedidoH02,
  type ProdutoH02,
} from "@/lib/pedidos-h02";

const dataLocal = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export function dataH02(valor: string | Date | null | undefined) {
  if (valor == null || valor === "") return "—";
  const data = new Date(valor);
  return Number.isFinite(data.getTime()) ? dataLocal.format(data) : "—";
}

export function moedaH02(valor: number | null | undefined) {
  return typeof valor === "number" && Number.isFinite(valor) ? brl(valor) : "—";
}

export function situacaoH02(p: PedidoH02) {
  return grupoH02(p) === "aceitos"
    ? "Aceito · aguardando produção"
    : statusLabel(p.status, p.tipo_entrega);
}

function Dados({
  campos,
  className = "",
}: {
  campos: Array<[string, ReactNode]>;
  className?: string;
}) {
  return (
    <dl className={`h02-dados ${className}`.trim()}>
      {campos.map(([nome, valor]) => (
        <div key={nome}>
          <dt>{nome}</dt>
          <dd>{valor || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

type Evento = {
  chave: string;
  rotulo: string;
  data: string;
  actor: string | null;
  motivo?: string | null;
  anterior?: string | null;
  posterior?: string | null;
};

export function DetalhesPedidoH02({
  pedido: p,
  produtos,
  somenteLeitura,
  papeis = [],
}: {
  pedido: PedidoH02;
  produtos: Map<string, ProdutoH02>;
  somenteLeitura: boolean;
  papeis?: readonly string[] | undefined;
}) {
  const queryClient = useQueryClient();
  const totalCentavos = Math.round(Number(p.total || 0) * 100);
  const recebimentos = useRecebimentosPedido(p.id, totalCentavos);
  const ledgerIndisponivel =
    recebimentos.isError || recebimentos.data?.disponivel === false;
  const valorRecebido = ledgerIndisponivel
    ? "Ledger indisponível para este perfil"
    : recebimentos.data?.eventos.length
      ? brl(recebimentos.data.pagoCentavos / 100)
      : "Nenhum recebimento registrado no ledger";
  const saldoRecebido = ledgerIndisponivel || !recebimentos.data
    ? "Sem apuração do ledger"
    : brl(recebimentos.data.saldoCentavos / 100);
  async function aoSalvarObservacoes() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["h02-pedidos-recentes"] }),
      queryClient.invalidateQueries({ queryKey: ["h02-pedidos-periodo"] }),
      queryClient.invalidateQueries({ queryKey: ["central-pedidos"] }),
      queryClient.invalidateQueries({ queryKey: ["h02-historico", p.id] }),
    ]);
  }
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["h02-historico", p.id],
    queryFn: async ({ signal }) => {
      const [historico, motoboy, edicoes] = await Promise.all([
        supabase
          .from("pedido_status_historico")
          .select("id, para_status, motivo, actor, created_at")
          .eq("pedido_id", p.id)
          .order("created_at", { ascending: true })
          .abortSignal(signal),
        p.motoboy_id
          ? supabase
              .from("motoboys")
              .select("nome")
              .eq("id", p.motoboy_id)
              .abortSignal(signal)
              .maybeSingle()
          : Promise.resolve(null),
        (supabase as unknown as { from: (tabela: string) => any })
          .from("pedido_edicoes_auditoria")
          .select("id, campo, valor_anterior, valor_novo, motivo, actor, created_at")
          .eq("pedido_id", p.id)
          .order("created_at", { ascending: true })
          .abortSignal(signal),
      ]);
      const autores = [
        ...new Set(
          [
            p.aceito_por,
            p.conferido_por,
            p.liberado_por,
            p.retirado_por,
            ...(historico.data ?? []).map((evento) => evento.actor),
            ...(edicoes.data ?? []).map((edicao: { actor: string | null }) => edicao.actor),
          ].filter((id): id is string => Boolean(id)),
        ),
      ];
      const perfis = autores.length
        ? await supabase.from("profiles").select("id, nome").in("id", autores).abortSignal(signal)
        : null;
      return {
        eventos: historico.data ?? [],
        edicoes: edicoes.data ?? [],
        erroHistorico: !!historico.error || !!edicoes.error,
        pessoas: new Map(perfis?.data?.map((perfil) => [perfil.id, perfil.nome]) ?? []),
        motoboy: motoboy?.data?.nome,
      };
    },
  });
  const conhecido = (id: string | null) => {
    if (!id) return "Sem identificação registrada";
    return data?.pessoas.get(id) || "Nome não disponível para este perfil";
  };
  const marcos: Array<[string, string, string | null, string | null]> = [
    ["recebido", "Pedido criado", p.created_at, null],
    ["aceite", "Aceite da atendente", p.aceito_em_atendente ?? p.aceito_em, p.aceito_por],
    ["em_producao", "Início do preparo", p.preparo_em, null],
    ["pronto", "Pedido pronto", p.pronto_em, null],
    ["conferencia", "Conferência da produção", p.conferido_em, p.conferido_por],
    ["liberacao", "Liberação registrada", p.liberado_em, p.liberado_por],
    ["em_rota", "Saiu para entrega", p.saiu_em, null],
    ["retirado", "Retirada registrada", p.retirado_em, p.retirado_por],
    [
      "entregue",
      p.tipo_entrega === "retirada" ? "Retirada concluída" : "Entrega concluída",
      p.entregue_em,
      null,
    ],
  ];
  const eventos: Evento[] = marcos.flatMap(([chave, rotulo, dataMarco, actor]) =>
    dataMarco && !data?.eventos.some((e) => e.para_status === chave && e.created_at === dataMarco)
      ? [{ chave, rotulo, data: dataMarco, actor }]
      : [],
  );
  for (const e of data?.eventos ?? [])
    eventos.push({
      chave: e.id,
      rotulo: statusLabel(e.para_status, p.tipo_entrega),
      data: e.created_at,
      actor: e.actor,
      motivo: e.motivo,
    });
  for (const e of data?.edicoes ?? [])
    eventos.push({
      chave: `edicao:${e.id}`,
      rotulo: e.campo === "observacoes" ? "Observações alteradas" : `Edição de ${e.campo}`,
      data: e.created_at,
      actor: e.actor,
      motivo: e.motivo,
      anterior: e.valor_anterior,
      posterior: e.valor_novo,
    });
  eventos.sort((a, b) => a.data.localeCompare(b.data));
  const prazo = limitePrometido(p);
  const unidades = unidadesSalgadosH02(p.pedido_itens, produtos);
  const componentes = (id: string) =>
    produtos.get(id)?.nome ?? "Sabor sem identificação no catálogo";
  return (
    <>
      {!somenteLeitura && (
        <div className="h02-acoes mb-2">
          <EditarObservacoesPedido
            pedidoId={p.id}
            numero={p.numero}
            observacoes={p.observacoes}
            status={p.status}
            retiradoEm={p.retirado_em}
            papeis={papeis}
            onSalvo={() => aoSalvarObservacoes()}
            className="h02-botao"
          />
        </div>
      )}
      <Tabs defaultValue="cliente">
        <TabsList className="h02-abas" aria-label="Seções do pedido">
        {["Cliente", "Produtos", "Pagamento", "Operação", "Histórico"].map((nome, i) => (
          <TabsTrigger
            key={nome}
            value={["cliente", "produtos", "pagamento", "operacao", "historico"][i]!}
          >
            {nome}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="cliente">
        <Dados
          campos={[
            ["Nome", p.cliente_nome],
            ["Telefone", p.telefone],
            ["Modalidade", p.tipo_entrega === "retirada" ? "Retirada na loja" : "Entrega"],
            ["Endereço", [p.endereco, p.bairro, p.cidade, p.cep].filter(Boolean).join(" · ")],
            ["Complemento", p.complemento],
            [
              "Referência e acesso",
              [
                p.referencia,
                p.torre && "Torre " + p.torre,
                p.bloco && "Bloco " + p.bloco,
                p.apartamento && "Apto " + p.apartamento,
                p.andar && "Andar " + p.andar,
                p.interfone && "Interfone " + p.interfone,
              ]
                .filter(Boolean)
                .join(" · "),
            ],
            ["Pode subir", p.pode_subir == null ? "—" : p.pode_subir ? "Sim" : "Não"],
            ["Observações registradas", p.observacoes],
          ]}
        />
      </TabsContent>
      <TabsContent value="produtos">
        <p className="h02-nota">
          Total de salgados{" "}
          {rotuloQuantidadePedido(p.pedido_itens, unidades)}
        </p>
        <DarkTable
          className="h02-tabela"
          colunas={["Produto / composição", "Quantidade", "Preço unitário"]}
          vazio={p.pedido_itens.length ? undefined : "Nenhum item disponível."}
        >
          {p.pedido_itens.map((i) => (
            <DarkTableRow key={i.id}>
              <td>
                <strong>{i.nome}</strong>
                {!!i.pedido_item_componentes?.length && (
                  <ul>
                    {i.pedido_item_componentes.map((c) => (
                      <li key={c.produto_id}>
                        {c.quantidade} un. · {componentes(c.produto_id)}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td>{i.quantidade}</td>
              <td>{moedaH02(i.preco_unitario)}</td>
            </DarkTableRow>
          ))}
        </DarkTable>
        <Dados campos={[["Embalagem, separação e observações", p.observacoes]]} />
      </TabsContent>
      <TabsContent value="pagamento">
        <Dados
          className="h02-dados-financeiros"
          campos={[
            ["Subtotal", moedaH02(p.subtotal)],
            ["Desconto", moedaH02(p.desconto)],
            ["Taxa de entrega", moedaH02(p.taxa_entrega)],
            ["Total", moedaH02(p.total)],
            ["Forma", PAGAMENTO_LABEL[p.forma_pagamento] ?? p.forma_pagamento],
            ["Situação", PAGAMENTO_STATUS_LABEL[p.pagamento_status] ?? p.pagamento_status],
            [
              "Modalidade de pagamento",
              p.pagamento_modalidade === "na_entrega"
                ? "Na entrega (dinheiro)"
                : p.pagamento_modalidade === "online"
                  ? "Pagamento online (confirmação)"
                  : p.pagamento_modalidade,
            ],
            ["Confirmação registrada no pedido", dataH02(p.pagamento_em ?? p.pago_em)],
            ["Valor recebido", valorRecebido],
            ["Saldo pendente", saldoRecebido],
            [
              "Troco informado na observação (não é registro financeiro)",
              trocoSolicitadoH02(p.observacoes),
            ],
          ]}
        />
        <RecebimentosPedido
          pedidoId={p.id}
          totalCentavos={totalCentavos}
          formaOriginal={p.forma_pagamento}
        />
      </TabsContent>
      <TabsContent value="operacao">
        <Dados
          campos={[
            ["Situação atual", situacaoH02(p)],
            [
              "Prazo registrado",
              prazo ? dataH02(prazo) : "Prazo não registrado",
            ],
            ["Agendamento", p.agendado_para ? dataH02(p.agendado_para) : "Assim que possível"],
            [
              "Janela de entrada na cozinha",
              p.agendado_para ? dataH02(entradaJanelaProducao(p.agendado_para)) : "—",
            ],
            ["Observações de agendamento", p.agendamento_obs],
            ["Produção", PROD_LABEL[p.producao_status] ?? p.producao_status],
            ["Aceito por", conhecido(p.aceito_por)],
            ["Conferido por", conhecido(p.conferido_por)],
            ["Liberado por", conhecido(p.liberado_por)],
            ["Motoboy", data?.motoboy],
            [
              "Atraso ou ocorrência",
              [p.atraso_descricao, p.atraso_motivo, p.problema].filter(Boolean).join(" · "),
            ],
          ]}
        />
      </TabsContent>
      <TabsContent value="historico">
        {isPending && <p role="status">Carregando histórico…</p>}
        {(isError || data?.erroHistorico) && (
          <p role="alert">
            Histórico de transições e edições indisponível.{" "}
            <button className="h02-botao" onClick={() => void refetch()}>
              Tentar novamente
            </button>
          </p>
        )}
        <ol className="h02-eventos">
          {eventos.map((e) => (
            <li key={e.chave}>
              <strong>{e.rotulo}</strong>{" "}
              <span>
                {dataH02(e.data)}
                {e.actor && " · " + conhecido(e.actor)}
              </span>
              {e.motivo && <p>Motivo: {e.motivo}</p>}
              {(e.anterior != null || e.posterior != null) && (
                <p>
                  Anterior: {e.anterior ?? "—"} → Posterior: {e.posterior ?? "—"}
                </p>
              )}
            </li>
          ))}
        </ol>
        <RecebimentosPedido
          pedidoId={p.id}
          totalCentavos={totalCentavos}
          formaOriginal={p.forma_pagamento}
          compacto
        />
        {!somenteLeitura && <NotasAdmin pedidoId={p.id} numero={p.numero} />}
      </TabsContent>
      </Tabs>
    </>
  );
}
