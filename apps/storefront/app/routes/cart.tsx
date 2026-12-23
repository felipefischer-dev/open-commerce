import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { CartLine, removeId } from "@/components/cart-line";
import { CartSummary } from "@/components/cart-summary";
import { PageMeta } from "@/components/page-meta";
import { PageTitle } from "@/components/page-title";
import { ContactLinks } from "@/components/seller";
import { changeCart, useCart } from "@/hooks/use-cart";
import { useDestination } from "@/hooks/use-destination";
import { useQuote } from "@/hooks/use-quote";
import { addItem, countUnits, removeItem } from "@/lib/cart";
import { unitsLabel } from "@/lib/cart-texts";
import { hasContact } from "@/lib/purchase";
import { isQuoted } from "@/lib/quote-checks";
import { useStore } from "@/lib/store";
import type { CartItem, QuotedItem } from "@/lib/types";

interface Removed {
  item: CartItem;
  name: string;
  position: number;
}

function NoScript() {
  const store = useStore();
  return (
    <noscript>
      <p className="max-w-prose text-lg">
        O carrinho precisa do JavaScript do navegador.
        {hasContact(store) ? " Com ele desligado, peça direto à loja:" : null}
      </p>
      <ul className="mt-1 leading-11">
        <ContactLinks underlined />
      </ul>
    </noscript>
  );
}

export default function CartPage() {
  const cart = useCart();
  const destination = useDestination();
  const items = cart ?? [];
  const result = useQuote(items.length > 0 ? { items, destination } : null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  /** O que se sabia do último removido, para ele voltar com nome e preço. */
  const [last, setLast] = useState<QuotedItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const quoted = result.quote?.items ?? [];
  const known = new Map(
    (last ? [last, ...quoted] : quoted).map((item) => [item.variantId, item]),
  );

  function remove(item: CartItem, position: number): void {
    const details = known.get(item.variantId);
    // O botão clicado some junto com o item: o foco passa para o "Desfazer".
    flushSync(() => {
      changeCart((current) => removeItem(current, item.variantId));
      setNotice(null);
      setRemoved({ item, name: details?.name || "Item", position });
      setLast(details ?? null);
    });
    undoRef.current?.focus();
  }

  function undo({ item, position }: Removed): void {
    flushSync(() => {
      setNotice(changeCart((current) => addItem(current, item, position)));
      setRemoved(null);
    });
    // De volta ao botão que a pessoa tinha usado.
    document.getElementById(removeId(item.variantId))?.focus();
  }

  const lines = items.map((item, position) => (
    <CartLine
      key={item.variantId}
      item={item}
      known={known.get(item.variantId)}
      outdated={result.error !== null && !isQuoted(item, result.quote)}
      onRemove={() => remove(item, position)}
    />
  ));
  if (removed) {
    lines.splice(
      removed.position,
      0,
      <li
        key="removido"
        className="flex flex-wrap items-center justify-between gap-x-4 border-b py-3"
      >
        <span className="min-w-0 wrap-anywhere">
          {removed.name} saiu do carrinho.
        </span>
        <button
          ref={undoRef}
          type="button"
          onClick={() => undo(removed)}
          className="inline-flex min-h-11 cursor-pointer items-center link"
        >
          Desfazer<span className="sr-only"> a remoção de {removed.name}</span>
        </button>
      </li>,
    );
  }

  return (
    <>
      <PageMeta title="Carrinho" noIndex />
      <PageTitle title="Carrinho">
        {items.length > 0 ? (
          <p className="text-muted-foreground label:text-lg">
            {unitsLabel(countUnits(items))}
          </p>
        ) : null}
      </PageTitle>
      <div className="px-(--gutter) pt-6 lg:pt-8 label:pt-8">
        <NoScript />
        {cart === null ? (
          <p className="needs-js text-lg text-muted-foreground">
            Abrindo o carrinho…
          </p>
        ) : null}
        <p role="status" className="empty:hidden">
          {notice}
        </p>
        <div className="grid gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {lines.length > 0 ? (
            <ul aria-label="Itens do carrinho" className="border-t">
              {lines}
            </ul>
          ) : null}
          {items.length > 0 ? (
            <CartSummary cart={items} result={result} />
          ) : null}
        </div>
        {cart !== null && items.length === 0 ? (
          <div className="pt-6">
            <p className="text-lg">Seu carrinho está vazio.</p>
            <Link to="/produtos" className="mt-5 btn">
              Ver os produtos
            </Link>
          </div>
        ) : null}
      </div>
    </>
  );
}
