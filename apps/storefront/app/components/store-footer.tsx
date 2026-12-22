import { formatDocument, formatPhone } from "@open-commerce/shared";
import { Link } from "react-router";
import { whatsappUrl } from "@/lib/contact";
import { useStore } from "@/lib/store";

const LINK =
  "inline-flex min-h-11 items-center underline underline-offset-4 wrap-anywhere";

/** Quem vende e como falar. Dado que a loja não informou não aparece. */
export function StoreFooter() {
  const store = useStore();
  const hasSeller = store.name || store.document || store.address;
  const hasLinks = store.whatsapp || store.email || store.returnPolicy;
  if (!hasSeller && !hasLinks) return null;

  return (
    <footer className="mt-16 border-t">
      <div className="page flex flex-col gap-x-16 gap-y-4 py-8 text-sm sm:flex-row sm:justify-between">
        <div className="max-w-prose space-y-1 text-muted-foreground wrap-anywhere">
          {store.name ? (
            <p className="font-medium text-foreground">{store.name}</p>
          ) : null}
          {store.document ? <p>{formatDocument(store.document)}</p> : null}
          {store.address ? <p>{store.address}</p> : null}
        </div>
        {hasLinks ? (
          <ul>
            {store.whatsapp ? (
              <li>
                <a href={whatsappUrl(store.whatsapp)} className={LINK}>
                  WhatsApp {formatPhone(store.whatsapp)}
                </a>
              </li>
            ) : null}
            {store.email ? (
              <li>
                <a href={`mailto:${store.email}`} className={LINK}>
                  {store.email}
                </a>
              </li>
            ) : null}
            {store.returnPolicy ? (
              <li>
                <Link to="/trocas" className={LINK}>
                  Trocas e devoluções
                </Link>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </footer>
  );
}
