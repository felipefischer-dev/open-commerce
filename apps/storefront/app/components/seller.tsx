import { formatDocument, formatPhone } from "@open-commerce/shared";
import { whatsappUrl } from "@/lib/contact";
import { storeName, useStore } from "@/lib/store";

/**
 * Quem vende. Dado que a loja não informou não aparece. `named`: o nome da loja
 * já está logo acima, então ele não substitui a razão social.
 */
export function SellerLines({ named = false }: { named?: boolean }) {
  const store = useStore();
  const name = store.legalName || (named ? "" : storeName(store));
  return (
    <>
      {name ? <span className="block">{name}</span> : null}
      {store.document ? (
        <span className="block">{formatDocument(store.document)}</span>
      ) : null}
      {store.address ? <span className="block">{store.address}</span> : null}
    </>
  );
}

const CONTACT_LINK =
  "tap inline-block underline-offset-4 wrap-anywhere hover:underline";

export function ContactLinks({ underlined = false }: { underlined?: boolean }) {
  const store = useStore();
  const className = underlined ? `${CONTACT_LINK} underline` : CONTACT_LINK;
  return (
    <>
      {store.whatsapp ? (
        <li>
          <a href={whatsappUrl(store.whatsapp)} className={className}>
            WhatsApp {formatPhone(store.whatsapp)}
          </a>
        </li>
      ) : null}
      {store.email ? (
        <li>
          <a href={`mailto:${store.email}`} className={className}>
            {store.email}
          </a>
        </li>
      ) : null}
    </>
  );
}
