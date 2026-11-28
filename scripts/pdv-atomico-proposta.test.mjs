// Barreiras locais da proposta de integração atômica do PDV à 0142.
// Somente leitura de arquivos: sem banco, sem rede e sem escrita remota.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const sql = ler("../drizzle/migrations/0144_pdv_atomico_contrato_0142.sql");
const reversao = ler("../scripts/central-pg17/reverter-0144.sql");
const docs = ler(
  "../docs/projeto-diretor/central-atendente-retomada/consolidacao-operacional-fase1.md",
);
const pdv = ler("../src/routes/pdv.tsx");
const adaptador = ler("../src/lib/pdv-venda-atomica.ts");
const corte = ler("../src/lib/corte.ts");

test("minuta 0144 é local, não aplicada e aponta somente homologação", () => {
  assert.match(sql, /MINUTA LOCAL — NÃO APLICADA/);
  assert.match(sql, /lflzlcqinarrcgncafol/);
  assert.doesNotMatch(sql, /ruioyioynwwwiqbjznoa/);
  assert.match(reversao, /Reversão local da minuta 0144 — NÃO APLICADA/);
});

test("venda nasce pendente e usa a RPC canônica da 0142", () => {
  assert.ok(
    sql.includes("jsonb_set(p_dados, '{pagamento_imediato}', 'false'::jsonb, true)"),
    "a criação precisa forçar pagamento_imediato=false",
  );
  assert.match(sql, /public\.registrar_pagamento_pedido_efetivo\(/);
  assert.doesNotMatch(sql, /INSERT INTO public\.pedido_pagamento_eventos/);
  assert.match(
    sql,
    /UPDATE public\.pedido_pagamento_eventos\s+SET origem = 'pdv',\s+caixa_sessao_id = p_caixa_sessao_id/,
  );
  assert.doesNotMatch(sql, /SET\s+valor_centavos/);
});

test("chaves por linha são distintas, estáveis e não colidem com a trigger antiga", () => {
  assert.ok(
    sql.includes("'pdv:' || v_pedido_id::text || ':' || (v_i + 1)::text"),
    "a chave precisa derivar do pedido e do índice da linha",
  );
  assert.match(sql, /pedido:confirmacao:/);
  assert.match(sql, /ja_criado_legado/);
  assert.match(sql, /v_resposta ->> 'status' = 'repetido'/);
  assert.match(sql, /idempotencia_divergente_sessao/);
});

test("caixa: dinheiro exige sessão aberta; Pix/cartão exigem confirmação", () => {
  assert.match(sql, /caixa_sessoes/);
  assert.match(sql, /v_sessao_status <> 'aberta'/);
  assert.match(sql, /'status', 'caixa_fechado'/);
  assert.match(sql, /confirmacao_efetiva_requerida/);
  assert.match(sql, /caixa_sessao_id = p_caixa_sessao_id/);
  assert.match(sql, / dinheiro exige sessão de caixa aberta/);
});

test("a soma das linhas fecha com o total e a falha desfaz a transação", () => {
  assert.match(sql, /soma_pagamentos_divergente/);
  assert.match(sql, /v_soma <> v_total_centavos/);
  assert.match(sql, /EXCEPTION\s+WHEN SQLSTATE 'P0144'/);
  assert.match(sql, /criacao_recusada/);
  assert.match(sql, /pagamento_recusado/);
});

test("a minuta não concede capacidades nem amplia papéis", () => {
  assert.match(sql, /tem_capacidade\(v_uid, 'receber_pagamento'\)/);
  assert.match(sql, /public\.has_role\(v_uid, 'admin'::public\.app_role\)/);
  assert.match(sql, /public\.has_role\(v_uid, 'atendente'::public\.app_role\)/);
  assert.doesNotMatch(sql, /INSERT INTO neia_operacao\.usuario_capacidade/);
  assert.doesNotMatch(sql, /GRANT[\s\S]{0,80}TO anon/);
  assert.match(sql, /GRANT EXECUTE[\s\S]{0,160}TO authenticated/);
});

test("consulta por chave preserva a 0142 e acrescenta origem/sessão", () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.verificar_recebimento_por_chave/);
  assert.match(sql, /'origem', v_evento\.origem/);
  assert.match(sql, /'caixa_sessao_id', v_evento\.caixa_sessao_id/);
  assert.match(reversao, /'troco_centavos', v_evento\.troco_centavos/);
  assert.doesNotMatch(reversao, /'origem', v_evento\.origem/);
});

test("reversão remove apenas as adições da 0144", () => {
  assert.match(reversao, /DROP FUNCTION IF EXISTS public\.registrar_venda_pdv_atomica/);
  assert.match(reversao, /DROP COLUMN IF EXISTS caixa_sessao_id/);
  assert.match(reversao, /DROP COLUMN IF EXISTS origem/);
  assert.doesNotMatch(reversao, /DROP TABLE/);
});

test("consolidação documenta matriz, composição, backup e roteiro", () => {
  assert.match(docs, /Matriz de permissões/);
  assert.match(docs, /executar_financeiro/);
  assert.match(docs, /receber_pagamento/);
  assert.match(docs, /“Caixa” não é um papel/);
  assert.match(docs, /composição operacional não\s+cadastrada/);
  assert.match(docs, /Kit Reunião 50 Mini/);
  assert.match(docs, /BLOQUEADA_EXTENSOES_PG_CRON_VAULT/);
  assert.match(docs, /12\/12 arquivos/);
  assert.match(docs, /Roteiro de validação manual da Central/);
});

test("minuta 0144 usa a assinatura real de 5 argumentos da criação atômica", () => {
  assert.match(
    sql,
    /CREATE OR REPLACE FUNCTION public\.registrar_venda_pdv_atomica\(\s*p_id uuid,\s*p_dados jsonb,\s*p_itens jsonb,\s*p_pagamentos jsonb,\s*p_caixa_sessao_id uuid DEFAULT NULL\s*\)/,
  );
  assert.match(
    sql,
    /public\.criar_pedido_com_reserva\(p_id, 'pdv', v_dados, p_itens\)/,
    "a 0144 precisa chamar a criação com os 4 argumentos da 0143/0095",
  );
  assert.doesNotMatch(sql, /criar_pedido_com_reserva\(p_id, 'pdv', v_dados\)/);
  assert.match(reversao, /registrar_venda_pdv_atomica\(uuid, jsonb, jsonb, jsonb, uuid\)/);
});

test("integração do PDV está conectada, desativada por padrão e sem fallback no bundle de corte", () => {
  for (const trecho of ["pagtos", "dividirPagamento", "presetPagamento"])
    assert.ok(pdv.includes(trecho), `PDV não preserva ${trecho}`);
  assert.match(pdv, /ATTESTACAO_PDV_0144/);
  assert.match(pdv, /dependencias: ATTESTACAO_PDV_0144/);
  assert.match(pdv, /registrarVendaPdvAtomica/);
  assert.match(pdv, /verificarRecuperacaoPdv/);
  assert.match(pdv, /BUILD_PDV_CONTRATO_0144/);
  assert.match(pdv, /if \(!BUILD_PDV_CONTRATO_0144\)/);
  assert.match(pdv, /if \(avaliacaoPagamento\.exigeCaixa\)/);
  assert.match(pdv, /exigirConfirmacao: BUILD_PDV_CONTRATO_0144/);
  assert.match(pdv, /let pagoNaHora = modoRecebimento === "agora" && !temPix;/);
  assert.match(pdv, /pagoNaHora = modoRecebimento === "agora";/);
  assert.match(pdv, /modoRecebimento === "retirada"/);
  assert.match(pdv, /Valor entregue pelo cliente em reais/);
  assert.match(pdv, /Pagamento confirmado/);
  // Acesso literal: o bundler precisa eliminar o bloco legado por constant-folding.
  assert.match(corte, /import\.meta\.env\.VITE_FF_PDV_CONTRATO_0144 === "on"/);
  assert.doesNotMatch(corte, /import\.meta\.env\["VITE_FF_PDV_CONTRATO_0144"\]/);
});

test("attestation do corte 0144 é explícita, jamais otimista no build comum", () => {
  assert.match(adaptador, /DEPENDENCIAS_PDV_0144_CORTE/);
  assert.match(adaptador, /ATTESTACAO_PDV_0144/);
  assert.match(adaptador, /migration_0142: true/);
  assert.match(adaptador, /migration_0143: true/);
  assert.match(adaptador, /migration_0144: true/);
  assert.match(adaptador, /fallback_legado_removido: true/);
  // O build comum usa a attestation padrão (tudo `false`); a de corte, otimista,
  // só aparece quando a flag de build está ligada. A atribuição é explícita e
  // o call site repassa ATTESTACAO_PDV_0144 à RPC (ver teste anterior).
  assert.match(
    adaptador,
    /ATTESTACAO_PDV_0144: DependenciasPdv0144 = BUILD_PDV_CONTRATO_0144\s*\?\s*DEPENDENCIAS_PDV_0144_CORTE\s*:\s*DEPENDENCIAS_PDV_0144_PADRAO/,
  );
  assert.match(
    adaptador,
    /docs\/projeto-diretor\/central-atendente-retomada\/validacao-final-fase1-local\.md/,
  );
});

test("adaptador não escreve em tabela, usa a RPC canônica e consulta chaves após falha", () => {
  assert.match(adaptador, /registrar_venda_pdv_atomica/);
  assert.match(adaptador, /verificar_recebimento_por_chave/);
  assert.match(adaptador, /p_itens: mapearItens/);
  assert.match(adaptador, /p_pagamentos: mapearPagamentos/);
  assert.match(adaptador, /pagamento_imediato: false/);
  assert.match(adaptador, /confirmacao_efetiva_requerida/);
  assert.doesNotMatch(adaptador, /(?:supabase|cliente|db)\.from\(/);
  assert.doesNotMatch(adaptador, /INSERT INTO|UPDATE public|DELETE FROM/);
  assert.match(adaptador, /DEPENDENCIAS_PDV_0144_PADRAO/);
});
