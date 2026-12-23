import { PageMeta } from "@/components/page-meta";
import { type HomeData, homeView } from "@/lib/home";
import { useStore } from "@/lib/store";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import { HOMES } from "@/themes";
import type { Route } from "./+types/home";

/** O tema que mostra mais produtos na página inicial. */
const MAX_ITEMS = 8;

export async function loader(): Promise<HomeData> {
  const [withPhoto, all] = await Promise.all([
    CatalogRequests.listWithPhoto(),
    CatalogRequests.listProducts("1"),
  ]);
  const { items } = withPhoto.items.length > 0 ? withPhoto : all;
  return { items: items.slice(0, MAX_ITEMS), total: all.total };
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
      />
    </>
  );
}
