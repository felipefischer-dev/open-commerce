import { CartItemStatus, formatCents } from "@open-commerce/shared";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { DeliveryOptions, Retry } from "@/components/delivery-estimate";
import { PostalCodeForm } from "@/components/postal-code-form";
import { PurchaseBlock } from "@/components/purchase-block";
import { useDestination } from "@/hooks/use-destination";
import type { QuoteResult } from "@/hooks/use-quote";
import { countUnits } from "@/lib/cart";
import { cartMessage, unitsLabel } from "@/lib/cart-texts";
import { contactAction } from "@/lib/contact";
import { deliverySummary, isAllArranged } from "@/lib/delivery-texts";
import { isCalculated, matchesCart, sameDestination } from "@/lib/quote-checks";
import { useStore } from "@/lib/store";
import type { CartItem, CheckoutQuote } from "@/lib/types";

type LoadedQuote = QuoteResult & { quote: CheckoutQuote };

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

/** Os valores do orçamento, ou o aviso de que eles são de outro carrinho. */
function Values({
  cart,
  result: { quote, loading, error, retry },
  children,
}: {
  cart: readonly CartItem[];
  result: LoadedQuote;
  children?: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);
  const units = countUnits(
    quote.items.filter(({ status }) => status === CartItemStatus.OK),
  );
  const leftOut = quote.items.filter(
    ({ status }) => status !== CartItemStatus.OK,
  ).length;

  function tryAgain(): void {
    retry();
    // O botão some enquanto os valores vêm.
    area.current?.focus({ preventScroll: true });
  }

  return (
    <div ref={area} tabIndex={-1} aria-busy={loading} className="mt-3">
      {error && !matchesCart(cart, quote) ? (
        <>
          <p>Não deu para atualizar os valores.</p>
          <Retry onClick={tryAgain} />
        </>
      ) : (
        <>
          <dl className="grid gap-2.5">
            {units > 0 ? (
              <div className="flex justify-between gap-4 text-[1.0625rem] font-semibold">
                <dt>Subtotal ({unitsLabel(units)})</dt>
                <dd className="tabular-nums">
                  {formatCents(quote.subtotalCents)}
                </dd>
              </div>
            ) : null}
            {children}
          </dl>
          {units > 0 && leftOut > 0 ? (
            <p className="mt-2 text-[0.9375rem]">
              {leftOut === 1
                ? "Valores sem o item com problema."
                : `Valores sem os ${leftOut} itens com problema.`}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function Checkout({
  cart,
  result,
  blocked,
}: {
  cart: readonly CartItem[];
  result: LoadedQuote;
  blocked: boolean;
}) {
  const { quote, destination, loading, error } = result;
  const wanted = useDestination();
  const [refused, setRefused] = useState(false);
  // Depois de uma falha, o frete na mão pode ser o do CEP anterior.
  const delivery =
    destination !== null &&
    isCalculated(quote) &&
    !quote.carrierFailed &&
    (!error || sameDestination(wanted, destination))
      ? quote.deliveryOptions
      : null;

  function finish(event: MouseEvent): void {
    if (!blocked) return;
    event.preventDefault();
    setRefused(true);
  }

  return (
    <Summary>
      <Values cart={cart} result={result}>
        <div className="flex justify-between gap-4">
          <dt>Entrega</dt>
          <dd className="text-right">
            {delivery ? deliverySummary(delivery) : "Calculada pelo CEP"}
          </dd>
        </div>
      </Values>
      <p className="mt-3 border-t pt-3 text-[0.9375rem] text-muted-foreground">
        {error && matchesCart(cart, quote)
          ? "Os valores podem ter mudado: não deu para atualizar."
          : loading
            ? "Atualizando os valores…"
            : delivery && isAllArranged(delivery)
              ? "A entrega é combinada e paga à parte, direto com a loja."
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
      <PurchaseBlock checkoutEnabled={quote.enabled} />
    </Summary>
  );
}

/** A loja desligou a venda pelo site: o carrinho vira o pedido na mensagem. */
function CheckoutOff({
  cart,
  result,
  message,
}: {
  cart: readonly CartItem[];
  result: LoadedQuote;
  message: string;
}) {
  const contact = contactAction(useStore(), "Pedido", message);
  return (
    <Summary>
      <Values cart={cart} result={result} />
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

function Loaded({
  cart,
  result,
}: {
  cart: readonly CartItem[];
  result: LoadedQuote;
}) {
  const { quote, error, retry } = result;
  const known = new Map(quote.items.map((item) => [item.variantId, item]));
  const message = cartMessage(cart, known);
  if (!quote.enabled) {
    return <CheckoutOff cart={cart} result={result} message={message} />;
  }
  const blocked = cart.some(({ variantId, quantity }) => {
    const item = known.get(variantId);
    if (!item || item.status === CartItemStatus.OK) return false;
    // Já ajustado, e a conferência falhou: não há problema à vista para resolver.
    return !(
      error &&
      item.maxQuantity !== null &&
      quantity <= item.maxQuantity
    );
  });
  return (
    <>
      <section aria-labelledby="entrega">
        <h2 id="entrega" className="mb-3 title-small">
          Entrega
        </h2>
        <PostalCodeForm onRepeat={retry} />
        <DeliveryOptions result={result} message={message} />
      </section>
      <Checkout cart={cart} result={result} blocked={blocked} />
    </>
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
  const { quote, error, retry } = result;
  const area = useRef<HTMLDivElement>(null);

  function tryAgain(): void {
    retry();
    area.current?.focus({ preventScroll: true });
  }

  return (
    <div ref={area} tabIndex={-1} className="min-w-0">
      {quote ? (
        <Loaded cart={cart} result={{ ...result, quote }} />
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <p>Seus itens continuam no carrinho.</p>
          <Retry onClick={tryAgain} />
        </div>
      ) : (
        <p role="status">Conferindo preços e estoque…</p>
      )}
    </div>
  );
}
