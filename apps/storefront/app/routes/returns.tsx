import { PageMeta } from "@/components/page-meta";
import { notFound } from "@/lib/api.server";
import { StoreRequests } from "@/requests/store.requests.server";
import type { Route } from "./+types/returns";

export async function loader() {
  const { returnPolicy } = await StoreRequests.readStore();
  if (!returnPolicy) throw notFound();
  return { returnPolicy };
}

export default function Returns({ loaderData }: Route.ComponentProps) {
  return (
    <div className="page py-10">
      <PageMeta title="Trocas e devoluções" canonical="/trocas" />
      <h1 className="font-display text-3xl font-semibold atelier:font-normal market:font-extrabold">
        Trocas e devoluções
      </h1>
      <p className="mt-4 max-w-prose leading-relaxed whitespace-pre-line wrap-anywhere">
        {loaderData.returnPolicy}
      </p>
    </div>
  );
}
