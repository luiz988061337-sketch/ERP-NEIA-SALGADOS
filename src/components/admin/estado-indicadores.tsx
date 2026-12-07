import { Button } from "@/components/ui/button";

export function EstadoIndicadores({
  erro,
  tentarNovamente,
}: {
  erro: boolean;
  tentarNovamente: () => unknown;
}) {
  return (
    <div role={erro ? "alert" : "status"} className="rounded-lg border border-border p-4 text-sm">
      {erro ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Indicadores indisponíveis.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void tentarNovamente()}>
            Tentar novamente
          </Button>
        </div>
      ) : "Carregando indicadores…"}
    </div>
  );
}
