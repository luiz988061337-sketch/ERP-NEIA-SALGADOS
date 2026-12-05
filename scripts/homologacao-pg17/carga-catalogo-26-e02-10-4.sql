-- E02.10.4 - catalogo comercial completo: 26 sabores vinculados.
-- PREPARADO LOCAL; NAO APLICADO EM HOMOLOGACAO OU PRODUCAO.
--
-- Persiste, de forma auditavel e idempotente:
--   * os 5 UUIDs ja aprovados, sem alterar seus dados;
--   * 21 produtos comerciais novos, deterministas e bloqueados, para os
--     sabores canonicos ainda sem produto;
--   * 26 vinculos sabor_chave -> produto_id por RPC administrativa;
--   * configuracao comercial dos 26 produtos com os precos aprovados por
--     categoria e disponibilidade PDV/cardapio bloqueada;
--   * 15 precos de categoria, 3 bebidas, 25 combos fixos, 7 kits inativos e
--     4 embalagens.
--
-- Nao cria lote, nao movimenta estoque, nao inventa custo/saldo e nao altera
-- pedidos, pagamentos, ledger, reservas, caixa ou contas. Todo produto novo
-- nasce disponivel=false, estoque=0 e custo=NULL (saldo desconhecido).
--
-- Ensaio: scripts/homologacao-pg17/ensaiar-catalogo-26-e02-10-4.test.sql
-- Reversao: preservar os vinculos e produtos; a carga nao deve ser "desfeita"
-- apagando identidade comercial. Ver plano-publicacao-e02-10-4.md.
BEGIN;

DO $carga$
DECLARE
  v_admin uuid;
  v_payload jsonb := $cadastro_e02_10${"etapa":"E02.9 + E02.9.1","sabores":[{"chave":"coxinha-frango","categoria":"fritos","nome":"Coxinha de frango","produto_id":null},{"chave":"bolinha-queijo","categoria":"fritos","nome":"Bolinha de queijo","produto_id":null},{"chave":"risoles-presunto-queijo","categoria":"fritos","nome":"Risoles de presunto e queijo","produto_id":null},{"chave":"croquete","categoria":"fritos","nome":"Croquete","produto_id":null},{"chave":"bolinho-calabresa","categoria":"fritos","nome":"Bolinho de calabresa","produto_id":null},{"chave":"bolinho-milho-queijo","categoria":"fritos","nome":"Bolinho de milho com queijo","produto_id":null},{"chave":"bolinho-azeitona","categoria":"fritos","nome":"Bolinho de azeitona","produto_id":null},{"chave":"trouxinha-milho-catupiry","categoria":"fritos","nome":"Trouxinha de milho com catupiry","produto_id":null},{"chave":"kibe","categoria":"fritos","nome":"Kibe","produto_id":null},{"chave":"pastel-carne","categoria":"mini-pasteis","nome":"Mini pastel de carne","produto_id":null},{"chave":"pastel-queijo","categoria":"mini-pasteis","nome":"Mini pastel de queijo","produto_id":null},{"chave":"pastel-pizza","categoria":"mini-pasteis","nome":"Mini pastel de pizza","produto_id":null},{"chave":"pastel-palmito","categoria":"mini-pasteis","nome":"Mini pastel de palmito","produto_id":null},{"chave":"esfirra-carne","categoria":"assados","nome":"Esfirra de carne","produto_id":null},{"chave":"esfirra-frango","categoria":"assados","nome":"Esfirra de frango","produto_id":null},{"chave":"esfirra-brocolis","categoria":"assados","nome":"Esfirra de brócolis","produto_id":null},{"chave":"enroladinho-presunto-queijo","categoria":"assados","nome":"Enroladinho de presunto e queijo","produto_id":null},{"chave":"hamburguinho","categoria":"assados","nome":"Hamburguinho","produto_id":null},{"chave":"ricota-zaatar","categoria":"assados","nome":"Ricota com zaatar","produto_id":null},{"chave":"empada-palmito","categoria":"empadas","nome":"Mini empada de palmito","produto_id":null},{"chave":"empada-frango","categoria":"empadas","nome":"Mini empada de frango","produto_id":null},{"chave":"pizza-calabresa","categoria":"mini-pizzas","nome":"Mini pizza de calabresa","produto_id":null},{"chave":"pizza-queijo","categoria":"mini-pizzas","nome":"Mini pizza de queijo","produto_id":null},{"chave":"pizza-presunto-queijo","categoria":"mini-pizzas","nome":"Mini pizza de presunto e queijo","produto_id":null},{"chave":"trouxinha-calabresa","categoria":"assados","nome":"Trouxinha de calabresa","produto_id":null},{"chave":"enroladinho-salsicha","categoria":"assados","nome":"Enroladinho de salsicha","produto_id":null}],"vinculosAssistidos":[{"sabor":"bolinho-calabresa","produto":"Bolinho de calabresa","produto_id":null},{"sabor":"bolinho-milho-queijo","produto":"Bolinho de milho com queijo","produto_id":null},{"sabor":"bolinha-queijo","produto":"Bolinho de queijo","produto_id":null},{"sabor":"coxinha-frango","produto":"Coxinha","produto_id":null},{"sabor":"risoles-presunto-queijo","produto":"Risolis","produto_id":null}],"precos":[{"categoria_sabor":"fritos","modalidade":"monte_combo","preco_centavos":4250},{"categoria_sabor":"fritos","modalidade":"sabor_50","preco_centavos":4250},{"categoria_sabor":"fritos","modalidade":"congelado","preco_centavos":75},{"categoria_sabor":"mini-pasteis","modalidade":"monte_combo","preco_centavos":4500},{"categoria_sabor":"mini-pasteis","modalidade":"sabor_50","preco_centavos":4500},{"categoria_sabor":"mini-pasteis","modalidade":"congelado","preco_centavos":80},{"categoria_sabor":"assados","modalidade":"monte_combo","preco_centavos":5000},{"categoria_sabor":"assados","modalidade":"sabor_50","preco_centavos":5000},{"categoria_sabor":"assados","modalidade":"congelado","preco_centavos":90},{"categoria_sabor":"empadas","modalidade":"monte_combo","preco_centavos":5400},{"categoria_sabor":"empadas","modalidade":"sabor_50","preco_centavos":5400},{"categoria_sabor":"empadas","modalidade":"congelado","preco_centavos":98},{"categoria_sabor":"mini-pizzas","modalidade":"monte_combo","preco_centavos":5400},{"categoria_sabor":"mini-pizzas","modalidade":"sabor_50","preco_centavos":5400},{"categoria_sabor":"mini-pizzas","modalidade":"congelado","preco_centavos":98}],"refrigerantes":[{"chave":"preparado:coca-cola-2l","nome":"Coca-Cola 2L","preco_centavos":1800,"produto_id":null},{"chave":"preparado:fanta-laranja-2l","nome":"Fanta Laranja 2L","preco_centavos":1500,"produto_id":null},{"chave":"preparado:vedete-taubaina-2l","nome":"Vedete Taubaína 2L","preco_centavos":1200,"produto_id":null}],"combos":[{"nome":"Clássico da Néia","descricao":"Os sabores mais tradicionais.","quantidades":{"coxinha-frango":20,"bolinha-queijo":15,"risoles-presunto-queijo":15},"id":"e02-5-fritos-01","categoria":"Fritos","preco":42.5,"disponivel":false,"composicao":"fixa"},{"nome":"Festa de Fritos","descricao":"Calabresa, kibe, croquete e coxinha.","quantidades":{"bolinho-calabresa":15,"kibe":15,"croquete":10,"coxinha-frango":10},"id":"e02-5-fritos-02","categoria":"Fritos","preco":42.5,"disponivel":false,"composicao":"fixa"},{"nome":"Queijo e Milho","descricao":"Seleção cremosa de queijo e milho.","quantidades":{"bolinha-queijo":20,"bolinho-milho-queijo":15,"trouxinha-milho-catupiry":15},"id":"e02-5-fritos-03","categoria":"Fritos","preco":42.5,"disponivel":false,"composicao":"fixa"},{"nome":"Da Casa","descricao":"Cinco sabores em partes iguais.","quantidades":{"bolinho-azeitona":10,"coxinha-frango":10,"risoles-presunto-queijo":10,"bolinho-calabresa":10,"kibe":10},"id":"e02-5-fritos-04","categoria":"Fritos","preco":42.5,"disponivel":false,"composicao":"fixa"},{"nome":"Sortido Completo","descricao":"Os nove sabores oficiais de fritos.","quantidades":{"coxinha-frango":8,"bolinha-queijo":8,"risoles-presunto-queijo":6,"croquete":6,"bolinho-calabresa":6,"bolinho-milho-queijo":5,"bolinho-azeitona":4,"trouxinha-milho-catupiry":4,"kibe":3},"id":"e02-5-fritos-05","categoria":"Fritos","preco":42.5,"disponivel":false,"composicao":"fixa"},{"nome":"Pastéis da Festa","descricao":"Quatro sabores para compartilhar.","quantidades":{"pastel-carne":20,"pastel-queijo":15,"pastel-pizza":10,"pastel-palmito":5},"id":"e02-5-mini-pasteis-01","categoria":"Mini Pastéis","preco":45,"disponivel":false,"composicao":"fixa"},{"nome":"Carne e Queijo","descricao":"Metade carne, metade queijo.","quantidades":{"pastel-carne":25,"pastel-queijo":25},"id":"e02-5-mini-pasteis-02","categoria":"Mini Pastéis","preco":45,"disponivel":false,"composicao":"fixa"},{"nome":"Pizza e Palmito","descricao":"Seleção leve e saborosa.","quantidades":{"pastel-pizza":20,"pastel-palmito":15,"pastel-carne":10,"pastel-queijo":5},"id":"e02-5-mini-pasteis-03","categoria":"Mini Pastéis","preco":45,"disponivel":false,"composicao":"fixa"},{"nome":"Palmito Especial","descricao":"Palmito em destaque.","quantidades":{"pastel-palmito":25,"pastel-queijo":15,"pastel-pizza":10},"id":"e02-5-mini-pasteis-04","categoria":"Mini Pastéis","preco":45,"disponivel":false,"composicao":"fixa"},{"nome":"Quatro Sabores","descricao":"Seleção equilibrada de mini pastéis.","quantidades":{"pastel-carne":15,"pastel-queijo":15,"pastel-pizza":10,"pastel-palmito":10},"id":"e02-5-mini-pasteis-05","categoria":"Mini Pastéis","preco":45,"disponivel":false,"composicao":"fixa"},{"nome":"Esfirras da Casa","descricao":"Carne, frango e presunto com queijo.","quantidades":{"esfirra-carne":20,"esfirra-frango":15,"enroladinho-presunto-queijo":15},"id":"e02-5-assados-01","categoria":"Assados","preco":50,"disponivel":false,"composicao":"fixa"},{"nome":"Assados do Chef","descricao":"Brócolis, ricota e clássicos assados.","quantidades":{"esfirra-brocolis":15,"ricota-zaatar":15,"hamburguinho":10,"enroladinho-salsicha":10},"id":"e02-5-assados-02","categoria":"Assados","preco":50,"disponivel":false,"composicao":"fixa"},{"nome":"Calabresa e Salsicha","descricao":"Trouxinhas e enroladinhos assados.","quantidades":{"trouxinha-calabresa":20,"enroladinho-salsicha":15,"esfirra-carne":15},"id":"e02-5-assados-03","categoria":"Assados","preco":50,"disponivel":false,"composicao":"fixa"},{"nome":"Hamburguinho e Cia","descricao":"Assados para a festa inteira.","quantidades":{"hamburguinho":20,"enroladinho-presunto-queijo":15,"esfirra-frango":15},"id":"e02-5-assados-04","categoria":"Assados","preco":50,"disponivel":false,"composicao":"fixa"},{"nome":"Sortido de Assados","descricao":"Os oito sabores oficiais de assados.","quantidades":{"esfirra-carne":8,"esfirra-frango":8,"esfirra-brocolis":7,"enroladinho-presunto-queijo":7,"hamburguinho":6,"ricota-zaatar":5,"trouxinha-calabresa":5,"enroladinho-salsicha":4},"id":"e02-5-assados-05","categoria":"Assados","preco":50,"disponivel":false,"composicao":"fixa"},{"nome":"Empadas Meio a Meio","descricao":"Palmito e frango em partes iguais.","quantidades":{"empada-palmito":25,"empada-frango":25},"id":"e02-5-empadas-01","categoria":"Mini Empadas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Mais Frango","descricao":"Frango em maior proporção.","quantidades":{"empada-frango":30,"empada-palmito":20},"id":"e02-5-empadas-02","categoria":"Mini Empadas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Mais Palmito","descricao":"Palmito em maior proporção.","quantidades":{"empada-palmito":30,"empada-frango":20},"id":"e02-5-empadas-03","categoria":"Mini Empadas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Frango Especial","descricao":"Seleção com destaque para frango.","quantidades":{"empada-frango":35,"empada-palmito":15},"id":"e02-5-empadas-04","categoria":"Mini Empadas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Palmito Especial","descricao":"Seleção com destaque para palmito.","quantidades":{"empada-palmito":35,"empada-frango":15},"id":"e02-5-empadas-05","categoria":"Mini Empadas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Pizzas da Festa","descricao":"Calabresa, queijo e presunto com queijo.","quantidades":{"pizza-calabresa":20,"pizza-queijo":20,"pizza-presunto-queijo":10},"id":"e02-5-mini-pizzas-01","categoria":"Mini Pizzas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Calabresa e Queijo","descricao":"Dois sabores em partes iguais.","quantidades":{"pizza-calabresa":25,"pizza-queijo":25},"id":"e02-5-mini-pizzas-02","categoria":"Mini Pizzas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Presunto e Queijo","descricao":"Presunto e queijo em destaque.","quantidades":{"pizza-presunto-queijo":25,"pizza-calabresa":15,"pizza-queijo":10},"id":"e02-5-mini-pizzas-03","categoria":"Mini Pizzas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Muito Queijo","descricao":"Queijo em maior proporção.","quantidades":{"pizza-queijo":30,"pizza-calabresa":10,"pizza-presunto-queijo":10},"id":"e02-5-mini-pizzas-04","categoria":"Mini Pizzas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Trio de Pizzas","descricao":"Seleção equilibrada dos três sabores.","quantidades":{"pizza-calabresa":20,"pizza-queijo":15,"pizza-presunto-queijo":15},"id":"e02-5-mini-pizzas-05","categoria":"Mini Pizzas","preco":54,"disponivel":false,"composicao":"fixa"},{"nome":"Econômico","descricao":"","quantidades":{"coxinha-frango":20,"bolinha-queijo":15,"risoles-presunto-queijo":15},"id":"e02-9-1-economico","categoria":"Fritos","preco":52.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:vedete-taubaina-2l":1},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Clássico","descricao":"","quantidades":{"coxinha-frango":20,"bolinha-queijo":15,"risoles-presunto-queijo":15},"id":"e02-9-1-classico","categoria":"Fritos","preco":57.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:coca-cola-2l":1},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Pastel","descricao":"","quantidades":{"pastel-carne":20,"pastel-queijo":15,"pastel-pizza":10,"pastel-palmito":5},"id":"e02-9-1-pastel","categoria":"Mini Pastéis","preco":57.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:fanta-laranja-2l":1},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Assados","descricao":"","quantidades":{"esfirra-carne":20,"esfirra-frango":15,"enroladinho-presunto-queijo":15},"id":"e02-9-1-assados","categoria":"Assados","preco":64.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:coca-cola-2l":1},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Família","descricao":"","quantidades":{"coxinha-frango":40,"bolinha-queijo":30,"risoles-presunto-queijo":30},"id":"e02-9-1-familia","categoria":"Fritos","preco":99.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:coca-cola-2l":1},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Festa","descricao":"","quantidades":{"coxinha-frango":80,"bolinha-queijo":60,"risoles-presunto-queijo":60},"id":"e02-9-1-festa","categoria":"Fritos","preco":199.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:coca-cola-2l":2},"disponivelPdv":false,"disponivelCardapio":false},{"nome":"Super Festa","descricao":"","quantidades":{"coxinha-frango":120,"bolinha-queijo":90,"risoles-presunto-queijo":90},"id":"e02-9-1-super-festa","categoria":"Fritos","preco":299.9,"disponivel":false,"composicao":"fixa","refrigerantes":{"preparado:coca-cola-2l":3},"disponivelPdv":false,"disponivelCardapio":false}],"embalagens":[{"tipo":"caixa_50","nome":"Caixa pequena (50 unidades)","capacidade":50,"aceitaCongelados":false},{"tipo":"caixa_100","nome":"Caixa grande (100 unidades)","capacidade":100,"aceitaCongelados":false},{"tipo":"saquinho_pequeno","nome":"Saquinho pequeno","capacidade":null,"aceitaCongelados":true},{"tipo":"saquinho_grande","nome":"Saquinho grande","capacidade":null,"aceitaCongelados":true}]}$cadastro_e02_10$;
  v_aprovados jsonb := '{
    "bolinho-calabresa": "bb7a2821-ddd8-496f-ba9f-bd6a8de66b74",
    "bolinho-milho-queijo": "0d365131-59f4-49a6-a384-ddccb2f4f43d",
    "bolinha-queijo": "ec11f2c4-996c-4f0b-b6f2-440091f879e6",
    "coxinha-frango": "3b1119dd-93c3-49ee-99d3-327baed0438c",
    "risoles-presunto-queijo": "5d25d634-ec6a-467d-b3ad-b85a7760c3d7"
  }'::jsonb;
  v_sabor record;
  v_item jsonb;
  v_produto uuid;
  v_categoria uuid;
  v_bebidas uuid;
  v_resultado jsonb;
  v_cfg jsonb;
  v_monte integer;
  v_sabor50 integer;
  v_congelado integer;
  v_esperado integer;
  v_total integer;
BEGIN
  IF current_database() <> 'neia_e02104_ensaio' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'carga exige copia restaurada local isolada (socket, banco neia_e02104_ensaio)';
  END IF;

  SELECT user_id INTO v_admin FROM public.user_roles WHERE role='admin' ORDER BY id LIMIT 1;
  IF v_admin IS NULL THEN RAISE EXCEPTION 'copia sem administrador autorizado'; END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);

  IF (SELECT count(*) FROM public.sabores_estoque) <> 26 THEN
    RAISE EXCEPTION 'catalogo canonico divergente';
  END IF;
  IF jsonb_array_length(v_payload->'sabores') <> 26 THEN
    RAISE EXCEPTION 'pacote comercial divergente';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(v_payload->'sabores') s
      LEFT JOIN public.sabores_estoque us ON us.chave = s->>'chave'
     WHERE us.chave IS NULL OR us.categoria <> s->>'categoria'
  ) THEN
    RAISE EXCEPTION 'identidade canonica divergente entre pacote e sabores_estoque';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.sabores_estoque s
     WHERE s.chave IN (SELECT jsonb_object_keys(v_aprovados))
       AND NOT EXISTS (
         SELECT 1 FROM public.produtos p
          WHERE p.id = (v_aprovados->>s.chave)::uuid)
  ) THEN
    RAISE EXCEPTION 'produto aprovado ausente';
  END IF;
  -- Nenhum produto estranho ao pacote (5 aprovados + 21 sabores + 3 bebidas).
  IF EXISTS (
    SELECT 1 FROM public.produtos p
     WHERE NOT (p.id = ANY (ARRAY(
             SELECT (v_aprovados->>s.chave)::uuid FROM public.sabores_estoque s
              WHERE s.chave IN (SELECT jsonb_object_keys(v_aprovados)))))
       AND p.id NOT IN (SELECT md5('e02.10:sabor:'||s.chave)::uuid FROM public.sabores_estoque s)
       AND p.id NOT IN (SELECT md5('e02.10:bebida:'||(b->>'chave'))::uuid
                          FROM jsonb_array_elements(v_payload->'refrigerantes') b)
  ) THEN
    RAISE EXCEPTION 'produto estranho ao pacote comercial; reconciliar antes';
  END IF;
  -- Nome duplicado com UUID divergente exige reconciliacao manual.
  IF EXISTS (
    SELECT 1 FROM public.sabores_estoque s
      JOIN public.produtos p ON lower(btrim(p.nome)) = lower(btrim(s.nome))
     WHERE s.chave NOT IN (SELECT jsonb_object_keys(v_aprovados))
       AND p.id <> md5('e02.10:sabor:'||s.chave)::uuid
  ) THEN
    RAISE EXCEPTION 'produto com mesmo nome e UUID divergente; reconciliacao manual necessaria';
  END IF;

  -- 1. Precos aprovados por categoria (15). A configuracao completa vem no loop.
  v_resultado := public.salvar_configuracao_comercial(
    'ec11f2c4-996c-4f0b-b6f2-440091f879e6'::uuid,
    '{"monteCombo":true,"vendaSabor50":true,"vendaCongelada":true,"disponivelPdv":false,"disponivelCardapio":false}'::jsonb,
    v_payload->'precos',
    md5('e02.10:precos:catalogo')::uuid,
    'e02.10:precos:catalogo');
  IF (v_resultado->>'salvo') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'precos nao salvos';
  END IF;
  IF (SELECT count(*) FROM public.comercial_categoria_precos) <> 15 THEN
    RAISE EXCEPTION 'quantidade de precos divergente';
  END IF;
  IF EXISTS (
    SELECT 1 FROM (VALUES
      ('fritos','monte_combo',4250), ('fritos','sabor_50',4250), ('fritos','congelado',75),
      ('mini-pasteis','monte_combo',4500), ('mini-pasteis','sabor_50',4500), ('mini-pasteis','congelado',80),
      ('assados','monte_combo',5000), ('assados','sabor_50',5000), ('assados','congelado',90),
      ('empadas','monte_combo',5400), ('empadas','sabor_50',5400), ('empadas','congelado',98),
      ('mini-pizzas','monte_combo',5400), ('mini-pizzas','sabor_50',5400), ('mini-pizzas','congelado',98)
    ) e(categoria, modalidade, preco)
    LEFT JOIN public.comercial_categoria_precos cp
      ON cp.categoria_sabor = e.categoria AND cp.modalidade = e.modalidade
    WHERE cp.preco_centavos IS DISTINCT FROM e.preco
  ) THEN
    RAISE EXCEPTION 'valor de preco divergente do aprovado';
  END IF;

  -- 2. Cria os 21 produtos comerciais restantes (deterministas, bloqueados).
  FOR v_sabor IN
    SELECT s.chave, s.nome, s.categoria
      FROM public.sabores_estoque s
     WHERE s.chave NOT IN (SELECT jsonb_object_keys(v_aprovados))
     ORDER BY s.ordem
  LOOP
    v_produto := md5('e02.10:sabor:'||v_sabor.chave)::uuid;
    SELECT id INTO v_categoria
      FROM public.categorias
     WHERE slug = CASE v_sabor.categoria
       WHEN 'fritos' THEN 'mini-fritos'
       WHEN 'mini-pasteis' THEN 'mini-pasteis'
       WHEN 'assados' THEN 'mini-assados'
       WHEN 'empadas' THEN 'mini-empadinhas'
       WHEN 'mini-pizzas' THEN 'mini-pizzas'
     END;
    IF v_categoria IS NULL THEN
      RAISE EXCEPTION 'categoria comercial ausente: %', v_sabor.categoria;
    END IF;
    SELECT max(preco_centavos) FILTER (WHERE modalidade='sabor_50')
      INTO v_sabor50
      FROM public.comercial_categoria_precos
     WHERE categoria_sabor = v_sabor.categoria;
    IF v_sabor50 IS NULL THEN
      RAISE EXCEPTION 'preco sabor_50 ausente: %', v_sabor.categoria;
    END IF;
    INSERT INTO public.produtos
      (id, categoria_id, nome, descricao, preco, disponivel, estoque, tipo_venda, custo)
    VALUES
      (v_produto, v_categoria, v_sabor.nome, '', round(v_sabor50 / 5000.0, 2), false, 0, 'unidade', NULL)
    ON CONFLICT (id) DO NOTHING;
    IF NOT EXISTS (
      SELECT 1 FROM public.produtos p
       WHERE p.id = v_produto
         AND p.categoria_id = v_categoria
         AND p.nome = v_sabor.nome
         AND p.preco = round(v_sabor50 / 5000.0, 2)
         AND p.disponivel = false
         AND p.estoque = 0
         AND p.custo IS NULL
    ) THEN
      RAISE EXCEPTION 'produto divergente apos criacao: %', v_sabor.chave;
    END IF;
  END LOOP;

  -- 3. Vincula os 26 sabores e grava a configuracao comercial completa.
  FOR v_sabor IN
    SELECT s.chave, s.categoria, s.produto_id
      FROM public.sabores_estoque s
     ORDER BY s.ordem
  LOOP
    IF v_aprovados ? v_sabor.chave THEN
      v_produto := (v_aprovados->>v_sabor.chave)::uuid;
    ELSE
      v_produto := md5('e02.10:sabor:'||v_sabor.chave)::uuid;
    END IF;
    IF v_sabor.produto_id IS NOT NULL AND v_sabor.produto_id <> v_produto THEN
      RAISE EXCEPTION 'vinculo divergente exige reconciliacao manual: %', v_sabor.chave;
    END IF;
    v_resultado := public.vincular_sabor_estoque_produto(v_sabor.chave, v_produto);
    IF coalesce(v_resultado->>'status','') NOT IN ('ok','ja_registrado') THEN
      RAISE EXCEPTION 'vinculo rejeitado: % -> %', v_sabor.chave, v_resultado->>'status';
    END IF;

    SELECT max(preco_centavos) FILTER (WHERE modalidade='monte_combo'),
           max(preco_centavos) FILTER (WHERE modalidade='sabor_50'),
           max(preco_centavos) FILTER (WHERE modalidade='congelado')
      INTO v_monte, v_sabor50, v_congelado
      FROM public.comercial_categoria_precos
     WHERE categoria_sabor = v_sabor.categoria;
    v_cfg := jsonb_build_object(
      'monteCombo', true,
      'vendaSabor50', true,
      'vendaCongelada', true,
      'disponivelPdv', false,
      'disponivelCardapio', false,
      'precoMonte50Centavos', v_monte,
      'precoSabor50Centavos', v_sabor50,
      'precoCongeladoCentavos', v_congelado);
    v_resultado := public.salvar_configuracao_comercial(
      v_produto, v_cfg, NULL,
      md5('e02.10:config:'||v_produto)::uuid,
      'e02.10:config:'||v_produto);
    IF (v_resultado->>'salvo') IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'configuracao nao salva: %', v_sabor.chave;
    END IF;
  END LOOP;

  -- 4. Bebidas, combos fixos e kits, embalagens.
  SELECT id INTO STRICT v_bebidas FROM public.categorias WHERE slug='bebidas';
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_payload->'refrigerantes') LOOP
    v_produto := md5('e02.10:bebida:'||(v_item->>'chave'))::uuid;
    INSERT INTO public.produtos(id, categoria_id, nome, preco, estoque, disponivel)
    VALUES(v_produto, v_bebidas, v_item->>'nome',
           (v_item->>'preco_centavos')::integer / 100.0, 0, false)
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.comercial_bebidas(chave, nome, preco_centavos, produto_id)
    VALUES(v_item->>'chave', v_item->>'nome', (v_item->>'preco_centavos')::integer, v_produto)
    ON CONFLICT (chave) DO NOTHING;
  END LOOP;
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_payload->'combos') LOOP
    SELECT coalesce(sum(value::integer), 0) INTO v_esperado
      FROM jsonb_each_text(v_item->'quantidades');
    v_cfg := v_item || jsonb_build_object(
      'quantidadeBase', v_esperado,
      'precoBaseCentavos', round((v_item->>'preco')::numeric * 100),
      'disponivel', false,
      'disponivelPdv', false,
      'disponivelCardapio', false);
    v_resultado := public.salvar_combo_comercial(
      v_item->>'id', v_cfg, v_item->'quantidades',
      md5('e02.10:combo:'||(v_item->>'id'))::uuid,
      'e02.10:combo:'||(v_item->>'id'));
    IF (v_resultado->>'salvo') IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'combo nao salvo: %', v_item->>'id';
    END IF;
  END LOOP;
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_payload->'embalagens') LOOP
    v_produto := md5('e02.10:embalagem:'||(v_item->>'tipo'))::uuid;
    INSERT INTO public.insumos(id, nome, categoria, unidade_base)
    VALUES(v_produto, v_item->>'nome', 'embalagem', 'un')
    ON CONFLICT (id) DO NOTHING;
    v_cfg := jsonb_build_object(
      'tipo', v_item->>'tipo',
      'pedidoEmCaixa50', false,
      'aceitaCongelados', coalesce((v_item->>'aceitaCongelados')::boolean, false));
    v_resultado := public.salvar_cadastro_embalagem(
      v_produto, v_cfg,
      md5('e02.10:embalagem:'||(v_item->>'tipo'))::uuid,
      'e02.10:embalagem:'||(v_item->>'tipo'));
    IF (v_resultado->>'salvo') IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'embalagem nao salva: %', v_item->>'tipo';
    END IF;
  END LOOP;

  -- 5. Estado final obrigatorio.
  IF (SELECT count(*) FROM public.sabores_estoque_vinculos WHERE ativo) <> 26
     OR (SELECT count(DISTINCT chave) FROM public.sabores_estoque_vinculos WHERE ativo) <> 26
     OR (SELECT count(DISTINCT produto_id) FROM public.sabores_estoque_vinculos WHERE ativo) <> 26
     OR (SELECT count(*) FROM public.sabores_estoque WHERE produto_id IS NULL) <> 0
     OR (SELECT count(*) FROM public.comercial_produto_config) <> 26
     OR (SELECT count(*) FROM public.comercial_categoria_precos) <> 15
     OR (SELECT count(*) FROM public.comercial_combos) <> 32
     OR (SELECT count(DISTINCT combo_chave) FROM public.comercial_combo_bebidas) <> 7
     OR (SELECT count(*) FROM public.comercial_bebidas) <> 3
     OR (SELECT count(*) FROM public.comercial_embalagens) <> 4
  THEN
    RAISE EXCEPTION 'contagem final divergente';
  END IF;
  IF EXISTS (SELECT 1 FROM public.comercial_combos
              WHERE disponivel OR disponivel_pdv OR disponivel_cardapio)
     OR EXISTS (SELECT 1 FROM public.comercial_produto_config
                 WHERE disponivel_pdv OR disponivel_cardapio)
  THEN
    RAISE EXCEPTION 'ativacao comercial indevida';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.sabores_estoque s
      JOIN public.produtos p ON p.id = md5('e02.10:sabor:'||s.chave)::uuid
     WHERE s.chave NOT IN (SELECT jsonb_object_keys(v_aprovados))
       AND (p.disponivel OR p.estoque <> 0 OR p.custo IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'produto novo com disponibilidade, estoque ou custo indevido';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.comercial_combo_sabores cs
      JOIN public.sabores_estoque s ON s.chave = cs.sabor_chave
     WHERE s.produto_id IS NULL
  ) THEN
    RAISE EXCEPTION 'combo referencia sabor sem vinculo';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lotes) THEN
    RAISE EXCEPTION 'carga nao pode criar lotes';
  END IF;

  -- 6. Auditoria unica da preparacao.
  IF NOT EXISTS (SELECT 1 FROM public.admin_logs WHERE acao = 'catalogo_26_sabores_preparado') THEN
    INSERT INTO public.admin_logs (actor, acao, detalhe)
    VALUES (v_admin, 'catalogo_26_sabores_preparado',
      jsonb_build_object(
        'vinculos', 26, 'produtos_novos', 21, 'produtos_aprovados', 5,
        'precos', 15, 'combos', 32, 'kits_inativos', 7,
        'bebidas', 3, 'embalagens', 4,
        'disponibilidade', 'bloqueada', 'estoque', 'desconhecido_ate_inventario')::text);
  END IF;
END
$carga$;

COMMIT;