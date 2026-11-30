import { Minus, Plus } from "lucide-react";

/**
 * Seletor universal de quantidade do PDV: [ − ] [ quantidade ] [ + ].
 *
 * A modalidade define se o centro aceita digitação. Os botões usam o passo
 * aprovado e nunca arredondam nem corrigem silenciosamente o valor informado.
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
  digitavel = true,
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
  digitavel?: boolean | undefined;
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
          readOnly={!digitavel}
          aria-readonly={!digitavel}
          title={digitavel ? "Digite a quantidade" : "Use os botões − e +"}
          onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))}
          className={`${compacto ? "h-9 w-16" : "h-11 w-20"} rounded-lg border border-[#D4A94A]/55 bg-[#121110] text-center text-sm font-bold text-foreground outline-none focus:border-[#F2CE6B] ${digitavel ? "" : "cursor-default select-none"}`}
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
