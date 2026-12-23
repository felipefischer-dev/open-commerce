import { CartItemStatus, formatCents } from "@open-commerce/shared";
import { type MouseEvent, type ReactNode, useState } from "react";
import { Link } from "react-router";
import { DeliveryOptions, Retry } from "@/components/delivery-estimate";
import { PostalCodeForm } from "@/components/postal-code-form";
import { PurchaseBlock } from "@/components/purchase-block";
import type { QuoteResult } from "@/hooks/use-quote";
import { countUnits } from "@/lib/cart";
import { cartMessage, unitsLabel } from "@/lib/cart-texts";
import { contactAction } from "@/lib/contact";
import { deliverySummary } from "@/lib/delivery-texts";
import { useStore } from "@/lib/store";
import type { CartItem, CheckoutQuote } from "@/lib/types";

function Summary({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="resumo" className="mt-9">
      <h2 id="resumo" className="title-small">
        Resumo
      </h2>
      {children}
    </section>
  );
}

function Subtotal({ quote }: { quote: CheckoutQuote }) {
  const units = countUnits(
    quote.items.filter(({ status }) => status === CartItemStatus.OK),
  );
  return (
    <div className="flex justify-between gap-4 text-[1.0625rem] font-semibold">
      <dt>Subtotal ({unitsLabel(units)})</dt>
      <dd className="tabular-nums">{formatCents(quote.subtotalCents)}</dd>
    </div>
  );
}

function Checkout({
  result,
  blocked,
}: {
  result: QuoteResult & { quote: CheckoutQuote };
  blocked: boolean;
}) {
  const { quote, destination, loading, error } = result;
  const [refused, setRefused] = useState(false);

  function finish(event: MouseEvent): void {
    if (!blocked) return;
    event.preventDefault();
    setRefused(true);
  }

  return (
    <Summary>
      <dl aria-busy={loading} className="mt-3 grid gap-2.5">
        <Subtotal quote={quote} />
        <div className="flex justify-between gap-4">
          <dt>Entrega</dt>
          <dd className="text-right">
            {destination && !quote.carrierFailed
              ? deliverySummary(quote.deliveryOptions)
              : "Calculada pelo CEP"}
          </dd>
        </div>
      </dl>
      <p className="mt-3 border-t pt-3 text-[0.9375rem] text-muted-foreground">
        {error
          ? "Os valores podem ter mudado: não deu para atualizar."
          : loading
            ? "Atualizando os valores…"
            : "Você escolhe a entrega e vê o total antes de pagar."}
      </p>
      {blocked ? (
        <p id="problema" className="mt-3 font-semibold">
          Há um item com problema. Ajuste ou remova para finalizar a compra.
        </p>
      ) : null}
      <Link
        to="/finalizar"
        onClick={finish}
        aria-describedby={blocked ? "problema" : undefined}
        className="mt-4 btn min-h-14 w-full text-[1.0625rem]"
      >
        Finalizar compra
      </Link>
      <p role="alert" className="sr-only">
        {blocked && refused
          ? "Há um item com problema. Ajuste ou remova para finalizar a compra."
          : null}
      </p>
      <PurchaseBlock />
    </Summary>
  );
}

/** A loja desligou a venda pelo site: o carrinho vira o pedido na mensagem. */
function CheckoutOff({
  quote,
  message,
}: {
  quote: CheckoutQuote;
  message: string;
}) {
  const contact = contactAction(useStore(), "Pedido", message);
  return (
    <Summary>
      <dl className="mt-3">
        <Subtotal quote={quote} />
      </dl>
      <p className="mt-4">
        A loja não está fechando pedidos pelo site agora.
        {contact ? " Mande os itens do carrinho e combine direto com ela." : ""}
      </p>
      {contact ? (
        <a
          href={contact.href}
          className="mt-4 btn min-h-14 w-full text-[1.0625rem]"
        >
          Pedir {contact.channel}
        </a>
      ) : null}
    </Summary>
  );
}

/** O que acompanha os itens: entrega, valores e o botão de finalizar. */
export function CartSummary({
  cart,
  result,
}: {
  cart: readonly CartItem[];
  result: QuoteResult;
}) {
  const { quote, error, loading, retry } = result;
  if (!quote) {
    return error ? (
      <div role="alert">
        <p>{error}</p>
        <p>Seus itens continuam no carrinho.</p>
        <Retry onClick={retry} />
      </div>
    ) : (
      <p role="status">Conferindo preços e estoque…</p>
    );
  }
  const known = new Map(quote.items.map((item) => [item.variantId, item]));
  const message = cartMessage(cart, known);
  if (!quote.enabled) return <CheckoutOff quote={quote} message={message} />;

  const blocked = cart.some(({ variantId }) => {
    const status = known.get(variantId)?.status;
    return status !== undefined && status !== CartItemStatus.OK;
  });
  const deliverable = quote.items.some(
    ({ status }) => status === CartItemStatus.OK,
  );
  return (
    <>
      <section aria-labelledby="entrega">
        <h2 id="entrega" className="mb-3 title-small">
          Entrega
        </h2>
        <PostalCodeForm />
        {deliverable || error || loading ? (
          <DeliveryOptions result={result} message={message} />
        ) : null}
      </section>
      <Checkout result={{ ...result, quote }} blocked={blocked} />
    </>
  );
}
