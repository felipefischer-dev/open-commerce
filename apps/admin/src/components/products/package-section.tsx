import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/products/form-section";
import { Button } from "@/components/ui/button";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { isPackageEmpty, type PackageState } from "@/lib/product-form";
import { FIELD, PACKAGE_SIDES } from "@/lib/product-validation";
import { cn } from "@/lib/utils";

const FIELDS: { name: keyof PackageState; label: string }[] = [
  { name: "weightGrams", label: "Peso (gramas)" },
  ...PACKAGE_SIDES,
];

export function PackageSection({ form }: { form: ProductFormApi }) {
  const { state, update } = form;
  const id = useId();
  const [open, setOpen] = useState(() => !isPackageEmpty(state.package));
  const hasError = FIELDS.some(({ name }) =>
    form.errorFor(FIELD.package(name)),
  );
  // Um erro abre a parte, e ela continua aberta enquanto a pessoa corrige.
  if (hasError && !open) setOpen(true);

  return (
    <FormSection
      title="Embalagem para envio"
      description="Opcional. Peso e medidas do pacote fechado, para calcular o frete."
    >
      <Button
        variant="outline"
        className="h-11 bg-card"
        aria-expanded={open}
        aria-controls={id}
        disabled={hasError}
        onClick={() => setOpen(!open)}
      >
        <ChevronDown aria-hidden className={cn(open && "rotate-180")} />
        {open ? "Ocultar peso e medidas" : "Informar peso e medidas"}
      </Button>
      <div
        id={id}
        hidden={!open}
        className="grid grid-cols-2 items-start gap-x-4 gap-y-5 lg:grid-cols-4"
      >
        {FIELDS.map(({ name, label }) => (
          <FormField
            key={name}
            label={label}
            inputMode={name === "weightGrams" ? "numeric" : "decimal"}
            autoComplete="off"
            value={state.package[name]}
            onChange={(event) => {
              const text = event.target.value;
              update((current) => ({
                ...current,
                package: { ...current.package, [name]: text },
              }));
            }}
            {...form.field(FIELD.package(name))}
          />
        ))}
      </div>
    </FormSection>
  );
}
