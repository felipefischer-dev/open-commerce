import {
  formatCents,
  ProductStatus,
  STORE_COVER_MIN_WIDTH,
  StoreTheme,
} from "@open-commerce/shared";
import type { StoreFormState } from "@/lib/store-form";
import type { ProductSummary, Store } from "@/lib/types";

export interface PreviewProduct {
  id: string;
  name: string;
  price: string;
  /** Caminho da miniatura, como veio da API. */
  photo: string | null;
}

/** O que a prévia mostra: só o que a loja tem, na ordem da página inicial. */
export interface PreviewContent {
  name: string;
  logo: string | null;
  title: string;
  intro: string;
  /** Foto que abre a página. Null: a abertura é só letra. */
  photo: string | null;
  /** Só na Vitrine: foto de outro produto ao lado da principal. */
  second: string | null;
  /** O único produto já está na abertura: não se repete embaixo. */
  single: PreviewProduct | null;
  products: PreviewProduct[];
  action: string;
}

const SAMPLES: PreviewProduct[] = [
  { id: "a", name: "Primeiro produto", price: formatCents(5990), photo: null },
  { id: "b", name: "Segundo produto", price: formatCents(12_900), photo: null },
];

function forSale(products: readonly ProductSummary[]): PreviewProduct[] {
  const published = products
    .filter(({ status }) => status === ProductStatus.PUBLISHED)
    // A loja mostra do mais novo ao mais antigo, e o id cresce com a criação.
    .sort((a, b) => b.id.localeCompare(a.id))
    .map(({ id, name, minPriceCents, maxPriceCents, thumbUrl }) => {
      const price = formatCents(minPriceCents);
      return {
        id,
        name,
        price: minPriceCents === maxPriceCents ? price : `A partir de ${price}`,
        photo: thumbUrl,
      };
    });
  // Produto sem foto só entra na página inicial se nenhum tiver.
  const withPhoto = published.filter(({ photo }) => photo !== null);
  return withPhoto.length > 0 ? withPhoto : published;
}

export function previewContent(
  state: Pick<StoreFormState, "name" | "tagline" | "intro" | "theme">,
  { logo, cover }: Pick<Store, "logo" | "cover">,
  products: readonly ProductSummary[],
): PreviewContent {
  const name = state.name.trim() || "Nome da loja";
  const items = forSale(products);
  const opensWithCover = cover !== null && cover.width >= STORE_COVER_MIN_WIDTH;
  const opener = opensWithCover ? undefined : items[0];
  const photo = opensWithCover ? cover.url : (opener?.photo ?? null);
  const companion =
    state.theme === StoreTheme.SHOWCASE && photo !== null && items.length > 1
      ? items.find((item) => item !== opener)
      : undefined;
  const opened = photo === null ? [] : [opener, companion];
  const single = photo !== null && items.length === 1 ? opener : undefined;
  return {
    name,
    logo: logo?.url ?? null,
    title: state.tagline.trim() || name,
    intro: state.intro.trim(),
    photo,
    second: companion?.photo ?? null,
    single: single ?? null,
    products: single
      ? []
      : items.length === 0
        ? SAMPLES
        : [
            ...items.filter((item) => !opened.includes(item)),
            ...items.filter((item) => opened.includes(item)),
          ],
    action: items.length === 1 ? "Ver o produto" : "Ver os produtos",
  };
}

/** Degrau da frase: curta fica grande, longa ainda cabe. Igual ao da loja. */
export function headlineStep(text: string): 0 | 1 | 2 | 3 {
  const word = Math.max(...text.split(/\s+/).map((part) => part.length));
  if (text.length <= 26 && word <= 11) return 0;
  if (text.length <= 48 && word <= 14) return 1;
  return text.length <= 64 && word <= 17 ? 2 : 3;
}
