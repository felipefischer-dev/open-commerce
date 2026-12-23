import { StoreTheme } from "@open-commerce/shared";
import { Link } from "react-router";
import { purchaseFacts, purchaseTerms } from "@/lib/purchase";
import { useCheckoutEnabled, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const LIST: Record<StoreTheme, string> = {
  // Uma faixa colada na abertura, com fios entre as colunas.
  [StoreTheme.SHOWCASE]:
    "border-b px-(--gutter) max-md:divide-y md:auto-cols-fr md:grid-flow-col md:divide-x",
  [StoreTheme.WORKBENCH]:
    "mx-(--gutter) mt-(--section) gap-x-10 gap-y-6 border-t-2 border-foreground pt-7 md:grid-cols-3",
  [StoreTheme.LABEL]:
    "gap-x-11 gap-y-7 px-(--gutter) pt-12 md:grid-cols-3 lg:pt-18",
};

const ITEM: Record<StoreTheme, string> = {
  [StoreTheme.SHOWCASE]:
    "py-3.5 text-[0.9375rem] md:px-6 md:py-6.5 md:first:pl-0 md:last:pr-0",
  [StoreTheme.WORKBENCH]: "",
  [StoreTheme.LABEL]: "",
};

const TITLE: Record<StoreTheme, string> = {
  [StoreTheme.SHOWCASE]: "text-base font-semibold",
  [StoreTheme.WORKBENCH]: "text-xl font-semibold",
  [StoreTheme.LABEL]: "display text-[2.25rem] leading-none mb-2",
};

/** Pagamento, frete e desistência, antes de qualquer pedido. */
export function PurchaseFacts() {
  const store = useStore();
  const { theme } = store;
  const facts = purchaseFacts(purchaseTerms(store, useCheckoutEnabled()));
  return (
    <ul className={cn("grid", LIST[theme])}>
      {facts.map(({ title, text, to }) => (
        <li key={title} className={ITEM[theme]}>
          <p className={TITLE[theme]}>
            {to ? (
              <Link
                to={to}
                className="tap decoration-1 underline-offset-4 underline hover:decoration-2"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </p>
          <p className="max-w-[46ch] text-muted-foreground wrap-anywhere">
            {text}
          </p>
        </li>
      ))}
    </ul>
  );
}
