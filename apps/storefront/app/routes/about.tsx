import { Link } from "react-router";
import { PageMeta } from "@/components/page-meta";
import { ContactLinks, SellerLines } from "@/components/seller";
import { notFound } from "@/lib/api.server";
import { paragraphs } from "@/lib/layout";
import { summary } from "@/lib/product-texts";
import { hasContact, hasSeller } from "@/lib/purchase";
import { useStore } from "@/lib/store";
import { StoreRequests } from "@/requests/store.requests.server";
import { OPENINGS } from "@/themes";
import type { Route } from "./+types/about";

export async function loader() {
  const { about } = await StoreRequests.readStore();
  if (!about.trim()) throw notFound();
  return { about };
}

export default function About({ loaderData }: Route.ComponentProps) {
  const store = useStore();
  const Opening = OPENINGS[store.theme];
  const [lead, ...rest] = paragraphs(loaderData.about);
  return (
    <>
      <PageMeta
        title="Sobre a loja"
        description={lead ? summary(lead) : undefined}
        canonical="/sobre"
      />
      <Opening
        title="Sobre a loja"
        photo={
          store.aboutPhoto
            ? { image: store.aboutPhoto, alt: store.aboutPhotoAlt, slug: null }
            : null
        }
        action={
          <Link to="/produtos" className="btn w-full md:w-auto">
            Ver os produtos
          </Link>
        }
      />
      <div className="mt-12 grid items-start gap-x-16 gap-y-12 px-(--gutter) lg:mt-20 lg:grid-cols-[1.7fr_1fr]">
        <div className="max-w-[62ch] space-y-5 text-[1.0625rem] leading-relaxed wrap-anywhere">
          <p className="text-[1.3125rem] leading-snug whitespace-pre-line lg:text-2xl lg:leading-snug">
            {lead}
          </p>
          {rest.length > 0 ? (
            <p className="whitespace-pre-line">{rest.join("\n\n")}</p>
          ) : null}
        </div>
        {hasSeller(store) || hasContact(store) ? (
          <aside className="border-t-2 border-foreground pt-5">
            <h2 className="title-small">Quem vende</h2>
            <p className="mt-3 text-muted-foreground wrap-anywhere">
              <SellerLines />
            </p>
            {hasContact(store) ? (
              <ul className="mt-4 leading-11">
                <ContactLinks underlined />
              </ul>
            ) : null}
          </aside>
        ) : null}
      </div>
    </>
  );
}
