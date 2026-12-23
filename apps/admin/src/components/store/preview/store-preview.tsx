import {
  STORE_THEME_LABELS,
  type StoreColors,
  StoreTheme,
  storeStyle,
} from "@open-commerce/shared";
import type { ComponentType, CSSProperties } from "react";
import type { StoreFormState } from "@/lib/store-form";
import { type PreviewContent, previewContent } from "@/lib/store-preview";
import type { Store } from "@/lib/types";
import { useProducts } from "@/queries/products.queries";
import { LabelPreview } from "./label-preview";
import { ShowcasePreview } from "./showcase-preview";
import { WorkbenchPreview } from "./workbench-preview";

const PREVIEWS: Record<
  StoreTheme,
  ComponentType<{ content: PreviewContent }>
> = {
  [StoreTheme.SHOWCASE]: ShowcasePreview,
  [StoreTheme.WORKBENCH]: WorkbenchPreview,
  [StoreTheme.LABEL]: LabelPreview,
};

/**
 * Desenho da página inicial no computador. As variáveis de `storeStyle` trocam
 * as cores do painel só aqui dentro. É uma imagem: nada nela recebe foco.
 */
export function StorePreview({
  state,
  photos,
  colors,
}: {
  state: StoreFormState;
  photos: Pick<Store, "logo" | "cover">;
  colors: StoreColors;
}) {
  const { data: products } = useProducts();
  const content = previewContent(state, photos, products ?? []);
  const { theme } = state;
  const Preview = PREVIEWS[theme];
  return (
    <>
      <div
        role="img"
        aria-label={`Prévia da loja com o tema ${STORE_THEME_LABELS[theme]}`}
        style={storeStyle(theme, colors) as CSSProperties}
        className="@container overflow-hidden rounded-[0.5rem] border border-(--input) bg-background text-foreground"
      >
        {/* Uma tela de 1280px encolhida: cada passo de espaço vale 4px dela. */}
        <div
          style={
            {
              "--spacing": "calc(100cqw / 320)",
              fontFamily: "var(--font-sans)",
            } as CSSProperties
          }
          className="text-[max(0.6875rem,1.5cqw)] leading-snug"
        >
          <Preview content={content} />
        </div>
      </div>
      {products && content.samples ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Os produtos da prévia são exemplos. Publique o primeiro para ver os
          seus.
        </p>
      ) : null}
    </>
  );
}
