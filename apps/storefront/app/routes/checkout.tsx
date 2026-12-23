import { useState } from "react";
import { Link } from "react-router";
import { Checkout } from "@/components/checkout";
import { PageMeta } from "@/components/page-meta";
import { PageTitle } from "@/components/page-title";
import { ContactLinks } from "@/components/seller";
import { useCart } from "@/hooks/use-cart";
import { attemptStore } from "@/lib/attempt-store";
import type { Cart } from "@/lib/cart";
import { openDoubts } from "@/lib/order-attempt";
import { hasContact } from "@/lib/purchase";
import { useStore } from "@/lib/store";

function NoScript() {
  const store = useStore();
  return (
    <noscript>
      <p className="max-w-prose text-lg">
        Para comprar pelo site, ative o JavaScript do navegador.
        {hasContact(store) ? " Com ele desligado, peça direto à loja:" : null}
      </p>
      <ul className="mt-1 leading-11">
        <ContactLinks underlined />
      </ul>
    </noscript>
  );
}

export default function CheckoutPage() {
  const saved = useCart();
  /** O carrinho do pedido que está a caminho; outra aba pode esvaziar o salvo. */
  const [sent, setSent] = useState<Cart | null>(null);
  const cart = sent ?? saved;
  return (
    <>
      <PageMeta title="Finalizar compra" noIndex />
      <PageTitle title="Finalizar compra">
        <Link to="/carrinho" className="tap link">
          Voltar ao carrinho
        </Link>
      </PageTitle>
      <div className="px-(--gutter) pt-6 lg:pt-8 label:pt-8">
        <NoScript />
        {cart === null ? (
          <p className="needs-js text-lg text-muted-foreground">
            Abrindo o carrinho…
          </p>
        ) : cart.length === 0 ? (
          <>
            <p className="text-lg">
              Seu carrinho está vazio. Escolha um produto para comprar.
            </p>
            {/* Outra aba pode esvaziar o carrinho antes de a resposta se perder. */}
            {openDoubts(attemptStore.read(), Date.now()).length > 0 ? (
              <p role="alert" className="mt-3 max-w-prose">
                O envio que você fez há pouco pode ter criado um pedido. Confira
                o seu e-mail ou fale com a loja antes de comprar de novo.
              </p>
            ) : null}
            <Link to="/produtos" className="mt-5 btn">
              Ver os produtos
            </Link>
          </>
        ) : (
          <Checkout cart={cart} onSending={setSent} />
        )}
      </div>
    </>
  );
}
