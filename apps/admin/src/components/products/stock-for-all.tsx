import { useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { setAllStock } from "@/lib/product-form";
import { stockError } from "@/lib/product-validation";

export function StockForAll({ form }: { form: ProductFormApi }) {
  const [stock, setStock] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");

  function apply(): void {
    const problem = stockError(stock);
    setError(problem);
    setDone("");
    if (problem) return;
    form.update((current) => setAllStock(current, stock.trim()));
    setDone(`Estoque ${stock.trim()} em todas as combinações.`);
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="sm:w-48">
          <FormField
            label="Estoque para todas"
            inputMode="numeric"
            autoComplete="off"
            value={stock}
            error={error ?? undefined}
            onChange={(event) => {
              setStock(event.target.value);
              setError(null);
              setDone("");
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              apply();
            }}
          />
        </div>
        <Button
          variant="outline"
          className="h-11 bg-card sm:mt-6 lg:mt-5.5"
          onClick={apply}
        >
          Usar o mesmo estoque em todas
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground not-empty:mt-2">
        {done}
      </p>
    </div>
  );
}
