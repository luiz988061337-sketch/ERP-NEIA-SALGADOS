import { Minus, Plus } from "lucide-react";

/**
 * Seletor universal de quantidade do PDV (E02.2): [ − ] [ digitável ] [ + ].
 *
 * O campo aceita substituição total por teclado/toque. Os botões usam o passo
 * da modalidade e NUNCA arredondam nem corrigem silenciosamente o valor
 * digitado: a validação é feita pelo chamador, que recebe o texto digitado.
 */
export function SeletorQuantidade({
  valor,
  onChange,
  passo,
  minimo,
  disponivel = null,
  erro = null,
  rotulo = "Quantidade",
  compacto = false,
  id,
}: {
  valor: number | string;
  onChange: (texto: string) => void;
  passo: number;
  minimo: number;
  disponivel?: number | null | undefined;
  erro?: string | null | undefined;
  rotulo?: string | undefined;
  compacto?: boolean | undefined;
  id?: string | undefined;
}) {
  const atual = Number(valor);
  const base = Number.isSafeInteger(atual) && atual > 0 ? atual : minimo;
  const limite =
    disponivel !== null && Number.isSafeInteger(disponivel) && disponivel >= 0 ? disponivel : null;
  const incrementar = () => onChange(String(base + Math.max(1, passo)));
  const decrementar = () => {
    const proximo = base - Math.max(1, passo);
    onChange(String(proximo < minimo ? minimo : proximo));
  };
  const limiteAtingido = limite !== null && base >= limite;
  const tamanho = compacto ? "size-9" : "size-11";

  return (
    <div className="space-y-1" data-testid={id ? `seletor-${id}` : undefined}>
      <div className="flex items-center gap-1.5" role="group" aria-label={rotulo}>
        <button
          type="button"
          onClick={decrementar}
          aria-label={`Diminuir ${rotulo}`}
          className={`${tamanho} grid shrink-0 place-items-center rounded-lg border border-[#D4A94A]/55 bg-[#121110] text-[#F2CE6B] transition-colors hover:bg-[#F2CE6B] hover:text-[#14120C] disabled:opacity-40`}
          disabled={base <= minimo}
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <input
          aria-label={rotulo}
          inputMode="numeric"
          type="text"
          value={String(valor)}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))}
          className={`${compacto ? "h-9 w-16" : "h-11 w-20"} rounded-lg border border-[#D4A94A]/55 bg-[#121110] text-center text-sm font-bold text-foreground outline-none focus:border-[#F2CE6B]`}
        />
        <button
          type="button"
          onClick={incrementar}
          aria-label={`Aumentar ${rotulo}`}
          className={`${tamanho} grid shrink-0 place-items-center rounded-lg border border-[#ffd252] bg-[#ffd252] text-[#17110a] transition-transform hover:scale-105 disabled:opacity-40`}
          disabled={limiteAtingido}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
      {erro ? (
        <p role="alert" className="text-[11px] text-[#F16A6A]">
          {erro}
        </p>
      ) : limite !== null ? (
        <p className="text-[11px] text-[#A09A8E]">Disponível: {limite}</p>
      ) : null}
    </div>
  );
}
