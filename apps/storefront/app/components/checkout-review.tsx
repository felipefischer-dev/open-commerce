import { CartItemStatus } from "@open-commerce/shared";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { OrderItems } from "@/components/order-items";
import { OrderTotals } from "@/components/order-totals";
import { SellerLines } from "@/components/seller";
import { attemptStore } from "@/lib/attempt-store";
import { hasProblem } from "@/lib/checkout-changes";
import { openDoubts } from "@/lib/order-attempt";
import { hasSeller } from "@/lib/purchase";
import { useStore } from "@/lib/store";
import type { CheckoutQuote, DeliveryOption, QuotedItem } from "@/lib/types";

function isFine({ status }: QuotedItem): boolean {
  return status === CartItemStatus.OK;
}

function problemText({ name, status, maxQuantity }: QuotedItem): string {
  const product = name || "Um produto que saiu da loja";
  return status === CartItemStatus.NOT_ENOUGH && maxQuantity !== null
    ? `${product}: só há ${maxQuantity}.`
    : `${product}: indisponível.`;
}

/** Ocupa o lugar do botão, porque o pedido seria recusado. */
export function Problems({
  quote,
  focused = false,
}: {
  quote: CheckoutQuote;
  /** O botão que estava aqui tinha o foco. */
  focused?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) box.current?.focus();
  }, [focused]);
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="rounded-base border border-input p-4 outline-none"
    >
      <p className="font-semibold">Ajuste o carrinho para continuar.</p>
      <ul className="mt-1">
        {quote.items
          .filter((item) => !isFine(item))
          .map((item) => (
            <li key={item.variantId} className="wrap-anywhere">
              {problemText(item)}
            </li>
          ))}
      </ul>
      {openDoubts(attemptStore.read(), Date.now()).length > 0 ? (
        <p className="mt-2">
          O envio que você fez há pouco pode ter criado um pedido com estes
          itens. Confira o seu e-mail ou fale com a loja antes de comprar de
          novo.
        </p>
      ) : null}
      <Link to="/carrinho" className="mt-4 btn">
        Voltar ao carrinho
      </Link>
    </div>
  );
}

function Terms() {
  const store = useStore();
  return (
    <div className="mt-5 grid gap-3 border-t pt-4 text-[0.9375rem]">
      {hasSeller(store) ? (
        <p className="wrap-anywhere">
          <span className="font-semibold">Quem vende</span>
          <SellerLines />
        </p>
      ) : null}
      <p>
        <span className="block font-semibold">7 dias para desistir</span>
        Contados do dia em que você recebe, com o dinheiro de volta, inclusive o
        frete.{" "}
        <Link to="/trocas" className="tap underline underline-offset-4">
          Como desistir
        </Link>
      </p>
    </div>
  );
}

/** Itens, valores, quem vende e o botão. */
export function CheckoutReview({
  quote,
  option,
  changes,
  busy,
  sending,
  failure,
  doubt,
  unlike,
}: {
  quote: CheckoutQuote;
  option: DeliveryOption | null;
  /** O que mudou de preço desde que a página abriu. */
  changes: readonly string[];
  busy: boolean;
  sending: boolean;
  /** Por que o último envio não deu certo. */
  failure: string | null;
  /** Outro envio ficou sem resposta. */
  doubt: boolean;
  /** Os dados da tela não são os de nenhum envio sem resposta. */
  unlike: boolean;
}) {
  const blocked = hasProblem(quote);
  return (
    <section aria-labelledby="revisao" className="lg:sticky lg:top-8">
      <h2 id="revisao" className="mb-4 title-small">
        Revise o pedido
      </h2>
      <OrderItems
        items={quote.items
          .filter(isFine)
          .map((item) => ({ ...item, id: item.variantId }))}
      />
      <OrderTotals
        subtotalCents={quote.subtotalCents}
        delivery={blocked ? null : option}
        busy={busy}
      />
      <Terms />
      <div className="mt-5">
        <div role="alert">
          {failure ? (
            <p className="mb-3 rounded-base border border-input p-4 font-semibold">
              {failure}
            </p>
          ) : null}
          {changes.length > 0 ? (
            <div className="mb-3">
              <p className="font-semibold">Mudou desde que a página abriu:</p>
              <ul>
                {changes.map((change) => (
                  <li key={change} className="wrap-anywhere">
                    {change}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <div role="status">
          {doubt && !blocked ? (
            <p className="mb-3">
              O envio que você fez há pouco pode ter criado um pedido.{" "}
              {unlike ? "Com dados diferentes, este será outro. " : null}
              Confira o seu e-mail ou fale com a loja.
            </p>
          ) : null}
        </div>
        {blocked ? (
          <Problems quote={quote} focused={failure !== null} />
        ) : (
          <button
            type="submit"
            aria-disabled={sending}
            className="btn min-h-14 w-full cursor-pointer text-[1.0625rem] aria-disabled:cursor-default"
          >
            {sending ? "Enviando o pedido…" : "Fazer pedido e pagar"}
          </button>
        )}
        <p role="status" className="mt-2 text-[0.9375rem] empty:hidden">
          {busy
            ? "Atualizando os valores…"
            : sending
              ? "Pode levar alguns segundos. Não feche a página."
              : null}
        </p>
        <p className="mt-2 text-[0.9375rem] text-muted-foreground">
          O pagamento abre no Mercado Pago, com Pix ou cartão. A loja não vê os
          dados do cartão.
        </p>
      </div>
    </section>
  );
}
