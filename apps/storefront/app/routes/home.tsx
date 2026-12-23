import { PageMeta } from "@/components/page-meta";
import { type HomeData, homeView } from "@/lib/home";
import { useStore } from "@/lib/store";
import type { Testimonial } from "@/lib/types";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import { HOMES } from "@/themes";
import type { Route } from "./+types/home";

/** O tema que mostra mais produtos na página inicial. */
const MAX_ITEMS = 8;

/** Os produtos valem mais: sem os depoimentos, a página abre sem a seção. */
async function testimonialsOrNone(): Promise<Testimonial[]> {
  try {
    return await CatalogRequests.listTestimonials();
  } catch (error) {
    console.error(
      "A página inicial abriu sem os depoimentos:",
      error instanceof Response ? `a API respondeu ${error.status}` : error,
    );
    return [];
  }
}

export async function loader(): Promise<HomeData> {
  const [withPhoto, all, testimonials] = await Promise.all([
    CatalogRequests.listWithPhoto(),
    CatalogRequests.listProducts("1"),
    testimonialsOrNone(),
  ]);
  const { items } = withPhoto.items.length > 0 ? withPhoto : all;
  return { items: items.slice(0, MAX_ITEMS), total: all.total, testimonials };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const store = useStore();
  const ThemeHome = HOMES[store.theme];
  const empty = loaderData.items.length === 0;
  return (
    <>
      <PageMeta
        description={
          empty
            ? "Esta loja ainda está sendo preparada."
            : store.intro || undefined
        }
        canonical="/"
        // Sai com o primeiro produto, para o Google não guardar esta página.
        noIndex={empty}
      />
      <ThemeHome
        store={store}
        view={homeView(store, loaderData)}
        {...loaderData}
        // Loja em preparo só mostra o aviso.
        testimonials={empty ? [] : loaderData.testimonials}
      />
    </>
  );
}
