import { useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import type { Product } from "@/lib/types";
import { useDeleteProduct } from "@/queries/products.queries";

export function DeleteProduct({
  product,
  onDeleted,
}: {
  product: Product;
  onDeleted: () => void;
}) {
  const remove = useDeleteProduct();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function ask(): void {
    setConfirmation({
      title: `Excluir ${product.name}?`,
      description:
        "O produto e as fotos dele são apagados. Não dá para desfazer.",
      confirmLabel: "Excluir produto",
      destructive: true,
      onConfirm: () => remove.mutate(product.id, { onSuccess: onDeleted }),
    });
  }

  return (
    <div className="mb-16 border-t pt-8">
      <Button
        variant="outline"
        className="h-11 bg-card text-destructive hover:text-destructive"
        disabled={remove.isPending || remove.isSuccess}
        onClick={ask}
      >
        {remove.isPending ? "Excluindo…" : "Excluir produto"}
      </Button>
      {remove.error ? (
        <p role="alert" className="mt-3 text-destructive">
          {messageFrom(remove.error)}
        </p>
      ) : null}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </div>
  );
}
