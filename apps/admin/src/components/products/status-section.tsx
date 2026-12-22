import { PRODUCT_STATUS_LABELS, ProductStatus } from "@open-commerce/shared";
import { TriangleAlert } from "lucide-react";
import { FormSection } from "@/components/products/form-section";
import { RadioCards } from "@/components/products/radio-cards";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { isPackageEmpty } from "@/lib/product-form";

const CHOICES = [
  {
    value: ProductStatus.DRAFT,
    label: PRODUCT_STATUS_LABELS[ProductStatus.DRAFT],
    description: "Só você vê, aqui no painel.",
  },
  {
    value: ProductStatus.PUBLISHED,
    label: PRODUCT_STATUS_LABELS[ProductStatus.PUBLISHED],
    description: "Aparece para quem visita a loja.",
  },
];

export function StatusSection({
  form,
  hasPhotos,
}: {
  form: ProductFormApi;
  hasPhotos: boolean;
}) {
  const { state, update } = form;
  const published = state.status === ProductStatus.PUBLISHED;

  return (
    <FormSection title="Situação">
      <RadioCards
        legend="Situação do produto"
        choices={CHOICES}
        value={state.status}
        onChange={(status) => update((current) => ({ ...current, status }))}
      />
      <div role="status" className="space-y-3 empty:hidden">
        {published && !hasPhotos ? (
          <p className="flex gap-2 font-medium">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            Este produto está sem fotos. Dá para publicar assim, mas quem compra
            não vai ver como ele é.
          </p>
        ) : null}
        {isPackageEmpty(state.package) ? (
          <p className="text-sm text-muted-foreground">
            Sem peso e medidas da embalagem, o envio por transportadora não vai
            funcionar para este produto.
          </p>
        ) : null}
      </div>
    </FormSection>
  );
}
