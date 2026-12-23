import { Button } from "@/components/ui/button";

/** A atualização falhou, mas a última leitura continua na tela. */
export function RefreshError({
  consequence,
  onRetry,
}: {
  /** "A lista pode estar desatualizada." */
  consequence: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-destructive"
    >
      <p>Não foi possível atualizar. {consequence}</p>
      <Button
        variant="outline"
        className="h-11 bg-card text-foreground"
        onClick={onRetry}
      >
        Tentar de novo
      </Button>
    </div>
  );
}
