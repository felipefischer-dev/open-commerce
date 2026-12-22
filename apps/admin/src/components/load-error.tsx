import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";

export function LoadError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="mt-6 space-y-4">
      <p>{messageFrom(error)}</p>
      <Button className="h-11" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}
