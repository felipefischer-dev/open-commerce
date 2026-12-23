import { useState } from "react";
import { Link } from "react-router";
import { changeCart } from "@/hooks/use-cart";
import { addItem, quantityOf } from "@/lib/cart";

/** A confirmação aparece embaixo do botão, e o foco fica nele. */
export function AddToCart({
  slug,
  variantId,
}: {
  slug: string;
  variantId: string;
}) {
  const [message, setMessage] = useState("");

  function add(): void {
    let quantity = 0;
    const notice = changeCart((cart) => {
      const change = addItem(cart, { slug, variantId, quantity: 1 });
      quantity = quantityOf(change.cart, variantId);
      return change;
    });
    // O número muda a cada clique: igual, o leitor de tela não repetiria.
    setMessage(
      notice ??
        (quantity === 1
          ? "Adicionado ao carrinho."
          : `Adicionado. Agora são ${quantity} no carrinho.`),
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={add}
        className="needs-js mt-4.5 btn min-h-14 w-full cursor-pointer text-[1.0625rem]"
      >
        Adicionar ao carrinho
      </button>
      <noscript>
        <p className="mt-4.5">
          Para comprar pelo site, ative o JavaScript do navegador.
        </p>
      </noscript>
      <div role="status">
        {message ? (
          <p className="mt-3 flex flex-wrap items-center justify-between gap-x-4 rounded-base bg-surface px-4 py-1.5">
            <span className="py-1.5">{message}</span>
            <Link
              to="/carrinho"
              className="inline-flex min-h-11 items-center link"
            >
              Ver carrinho
            </Link>
          </p>
        ) : null}
      </div>
    </>
  );
}
