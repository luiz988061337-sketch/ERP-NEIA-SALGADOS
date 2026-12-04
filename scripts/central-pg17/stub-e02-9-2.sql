-- Estrutura sintética. As RPCs de criação, reserva e liberação são as migrations reais.
\ir stub-0143-0144.sql

ALTER TYPE public.app_role ADD VALUE 'producao';
CREATE TYPE public.order_status AS ENUM ('recebido','em_producao','pronto','cancelado','entregue');
CREATE TYPE public.pagamento AS ENUM ('dinheiro','pix','credito','debito');
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users SELECT uid FROM public.test_ctx;
-- O stub anterior não gravava itens na 0143. No contrato real são UUIDs.
ALTER TABLE public.pedido_item_componentes DROP COLUMN pedido_item_id;
ALTER TABLE public.pedido_itens ALTER COLUMN id DROP DEFAULT;
ALTER TABLE public.pedido_itens ALTER COLUMN id TYPE uuid USING gen_random_uuid();
ALTER TABLE public.pedido_itens ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.pedido_item_componentes
  ADD COLUMN pedido_item_id uuid NOT NULL REFERENCES public.pedido_itens(id);
ALTER TABLE public.pedido_status_historico
  ADD COLUMN IF NOT EXISTS actor uuid,
  ADD COLUMN IF NOT EXISTS motivo text;
ALTER TABLE public.pedidos
  ALTER COLUMN numero SET DEFAULT '101',
  ADD COLUMN cep text, ADD COLUMN complemento text, ADD COLUMN referencia text,
  ADD COLUMN tipo_imovel text, ADD COLUMN apartamento text, ADD COLUMN bloco text,
  ADD COLUMN torre text, ADD COLUMN andar text, ADD COLUMN interfone text,
  ADD COLUMN pode_subir boolean, ADD COLUMN cpf_cnpj text, ADD COLUMN nome_fiscal text,
  ADD COLUMN origem_cliente text, ADD COLUMN destino_lat numeric, ADD COLUMN destino_lng numeric,
  ADD COLUMN agendamento_obs text, ADD COLUMN tipo_evento text, ADD COLUMN campanha_origem text,
  ADD COLUMN distancia_km numeric, ADD COLUMN valor_por_km_aplicado numeric,
  ADD COLUMN entrega_snapshot jsonb, ADD COLUMN entrega_ajuste jsonb,
  ADD COLUMN endereco_estado text, ADD COLUMN endereco_place_id text;

CREATE TABLE public.sabores_estoque(chave text PRIMARY KEY, nome text NOT NULL, produto_id uuid);
CREATE TABLE public.sabores_estoque_vinculos(chave text PRIMARY KEY);
CREATE TABLE public.lotes(id uuid DEFAULT gen_random_uuid() PRIMARY KEY, produto_id uuid NOT NULL,
  restante integer NOT NULL, validade date, status text NOT NULL DEFAULT 'ativo');
CREATE TABLE public.reservas_estoque(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  pedido_id uuid NOT NULL, produto_id uuid NOT NULL, quantidade integer NOT NULL,
  lote_id uuid, status text NOT NULL);
CREATE TABLE public.reserva_consumos(reserva_id uuid, pedido_id uuid, produto_id uuid, quantidade integer);
CREATE TABLE public.estoque_movimentacoes(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  produto_id uuid, lote_id uuid, tipo text, quantidade integer, saldo_anterior integer,
  saldo_posterior integer, referencia_id uuid, referencia_tipo text, usuario_id uuid, observacao text);
CREATE TABLE public.insumos(id uuid PRIMARY KEY, nome text, categoria text NOT NULL DEFAULT 'embalagem',
  unidade_base text NOT NULL DEFAULT 'un', ativo boolean NOT NULL DEFAULT true,
  estoque_atual numeric NOT NULL DEFAULT 0, updated_at timestamptz DEFAULT now());
CREATE TABLE public.insumo_lotes(id uuid PRIMARY KEY, insumo_id uuid REFERENCES public.insumos(id),
  restante numeric NOT NULL, validade date, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.insumo_movimentacoes(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  insumo_id uuid, tipo text, quantidade numeric, saldo_antes numeric, saldo_depois numeric,
  referencia text, usuario uuid);
CREATE TABLE public.ficha_itens(ficha_id uuid, insumo_id uuid);
CREATE FUNCTION neia_operacao.consumir_insumos_pedido_interno(p_pedido_id uuid) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE v_ficha record;
BEGIN
  SELECT p_pedido_id AS id INTO v_ficha;
  RETURN (SELECT count(*)::text FROM public.ficha_itens fi WHERE fi.ficha_id = v_ficha.id);
END;
$$;

-- Adaptador de teste da baixa física já instalada em homologação.
-- Valida a integração chamadora e os efeitos simulados sobre lotes e reservas.
CREATE FUNCTION public.registrar_consumo_reserva(p_reserva uuid,p_qtd integer,p_idem uuid,p_produto uuid,p_observacao text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r public.reservas_estoque%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.reservas_estoque WHERE id=p_reserva AND status='ativa';
  IF NOT FOUND OR r.produto_id <> p_produto OR r.quantidade <> p_qtd THEN
    RETURN '{"status":"reserva_invalida"}';
  END IF;
  UPDATE public.lotes SET restante=restante-p_qtd WHERE produto_id=r.produto_id AND restante>=p_qtd;
  IF NOT FOUND THEN RETURN '{"status":"lotes_insuficientes"}'; END IF;
  INSERT INTO public.reserva_consumos VALUES (p_reserva,r.pedido_id,r.produto_id,p_qtd);
  UPDATE public.reservas_estoque SET status='consumida' WHERE id=p_reserva;
  RETURN '{"status":"consumido"}';
END;
$$;
