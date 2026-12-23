import {
  coverOpens,
  formatCents,
  openingProduct,
  type PhotoSize,
  ProductStatus,
  StoreTheme,
  secondProduct,
} from "@open-commerce/shared";
import type { StoreFormState } from "@/lib/store-form";
import type { ProductSummary, Store } from "@/lib/types";

export interface PreviewProduct {
  id: string;
  name: string;
  price: string;
  /** Caminho da miniatura, como veio da API. */
  photo: string | null;
  /** Tamanho da foto original. */
  cover: PhotoSize | null;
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
  /** Nada publicado: os produtos da prévia são exemplos. */
  samples: boolean;
}

const SAMPLES: PreviewProduct[] = [
  { id: "a", name: "Primeiro produto", price: formatCents(5990) },
  { id: "b", name: "Segundo produto", price: formatCents(12_900) },
].map((sample) => ({ ...sample, photo: null, cover: null }));

/** Quantos produtos a página inicial da loja carrega. */
const HOME_MAX_PRODUCTS = 8;

function published(products: readonly ProductSummary[]): PreviewProduct[] {
  return (
    products
      .filter(({ status }) => status === ProductStatus.PUBLISHED)
      // A loja mostra do mais novo ao mais antigo, e o id cresce com a criação.
      .sort((a, b) => b.id.localeCompare(a.id))
      .map((product) => {
        const { id, name, minPriceCents, maxPriceCents } = product;
        const price = formatCents(minPriceCents);
        return {
          id,
          name,
          price:
            minPriceCents === maxPriceCents ? price : `A partir de ${price}`,
          photo: product.thumbUrl,
          cover: product.coverSize,
        };
      })
  );
}

export function previewContent(
  state: Pick<StoreFormState, "name" | "tagline" | "intro" | "theme">,
  { logo, cover }: Pick<Store, "logo" | "cover">,
  products: readonly ProductSummary[],
): PreviewContent {
  const name = state.name.trim() || "Nome da loja";
  const all = published(products);
  // Produto sem foto só entra na página inicial se nenhum tiver.
  const withPhoto = all.filter(({ photo }) => photo !== null);
  const items = (withPhoto.length > 0 ? withPhoto : all).slice(
    0,
    HOME_MAX_PRODUCTS,
  );
  const storePhoto = coverOpens(cover) ? cover : null;
  const opener = storePhoto ? undefined : openingProduct(items);
  const photo = storePhoto?.url ?? opener?.photo ?? null;
  // Conta também os sem foto, que a página inicial não mostra.
  const onlyOne = all.length === 1;
  const second =
    state.theme === StoreTheme.SHOWCASE && photo !== null && !onlyOne
      ? secondProduct(items, opener)
      : undefined;
  const opened = [opener, second];
  const single = onlyOne ? opener : undefined;
  return {
    name,
    logo: logo?.url ?? null,
    title: state.tagline.trim() || name,
    intro: state.intro.trim(),
    photo,
    second: second?.photo ?? null,
    single: single ?? null,
    products: single
      ? []
      : all.length === 0
        ? SAMPLES
        : [
            ...items.filter((item) => !opened.includes(item)),
            ...items.filter((item) => opened.includes(item)),
          ],
    action: onlyOne ? "Ver o produto" : "Ver os produtos",
    samples: all.length === 0,
  };
}
