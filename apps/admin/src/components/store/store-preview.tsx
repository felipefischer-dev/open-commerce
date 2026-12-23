import {
  formatCents,
  ProductStatus,
  STORE_THEME_LABELS,
  type StoreColors,
  StoreTheme,
  storeStyle,
} from "@open-commerce/shared";
import type { CSSProperties } from "react";
import { mediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useProducts } from "@/queries/products.queries";

interface Sample {
  id: string;
  name: string;
  priceCents: number;
  thumbUrl: string | null;
}

const PLACEHOLDERS: Sample[] = [
  { id: "a", name: "Primeiro produto", priceCents: 5990, thumbUrl: null },
  { id: "b", name: "Segundo produto", priceCents: 12_900, thumbUrl: null },
];

/** Usa os produtos publicados, se houver: a cor precisa combinar com as fotos. */
function useSamples(): Sample[] {
  const { data: products = [] } = useProducts();
  const published = products
    .filter((product) => product.status === ProductStatus.PUBLISHED)
    .slice(0, 2)
    .map(({ id, name, minPriceCents, thumbUrl }) => ({
      id,
      name,
      priceCents: minPriceCents,
      thumbUrl: thumbUrl ? mediaUrl(thumbUrl) : null,
    }));
  return published.length === 2 ? published : PLACEHOLDERS;
}

/**
 * Miniatura da loja. As variáveis de `storeStyle` trocam as cores do painel só
 * aqui dentro. É uma imagem: nada nela recebe foco ou clique.
 */
export function StorePreview({
  name,
  theme,
  colors,
}: {
  name: string;
  theme: StoreTheme;
  colors: StoreColors;
}) {
  const samples = useSamples();
  const workbench = theme === StoreTheme.WORKBENCH;
  const label = theme === StoreTheme.LABEL;
  const display: CSSProperties = { fontFamily: "var(--font-display)" };

  return (
    <div
      role="img"
      aria-label={`Prévia da loja com o tema ${STORE_THEME_LABELS[theme]}`}
      style={storeStyle(theme, colors) as CSSProperties}
      className="overflow-hidden rounded-[0.5rem] border border-input bg-background text-foreground"
    >
      <p
        style={display}
        className={cn(
          "truncate px-4 py-3 text-lg font-semibold",
          label && "bg-(--brand) font-extrabold text-(--brand-foreground)",
          !label && "border-b border-(--border)",
        )}
      >
        {name.trim() || "Nome da loja"}
      </p>
      <div
        className={cn("grid grid-cols-2 gap-4 p-4", workbench && "items-end")}
      >
        {samples.map((sample, index) => (
          <div
            key={sample.id}
            className={cn(
              "min-w-0",
              workbench && index === 0 && "col-span-2 grid grid-cols-2 gap-4",
              workbench && index === 1 && "hidden",
            )}
          >
            {sample.thumbUrl ? (
              <img
                src={sample.thumbUrl}
                alt=""
                style={{ aspectRatio: "var(--photo-ratio)" }}
                className="w-full rounded-lg bg-muted object-cover"
              />
            ) : (
              <div
                style={{ aspectRatio: "var(--photo-ratio)" }}
                className="w-full rounded-lg bg-muted"
              />
            )}
            <div className={cn("pt-2", workbench && "self-end")}>
              <p
                style={display}
                className={cn(
                  "truncate text-sm",
                  label && "text-lg font-extrabold",
                  workbench && "text-2xl leading-tight whitespace-normal",
                )}
              >
                {sample.name}
              </p>
              <p className="mt-1 text-sm font-semibold">
                {formatCents(sample.priceCents)}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="px-4 pb-4">
        <p className="rounded-md border border-(--primary-border) bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground">
          Pedir pelo WhatsApp
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Texto secundário, como prazos e avisos.
        </p>
      </div>
    </div>
  );
}
