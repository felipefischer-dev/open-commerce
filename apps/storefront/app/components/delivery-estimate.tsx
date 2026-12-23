import { formatPostalCode } from "@open-commerce/shared";
import { useState } from "react";
import { PostalCodeForm } from "@/components/postal-code-form";
import { useDestination } from "@/hooks/use-destination";
import { type QuoteResult, useQuote } from "@/hooks/use-quote";
import { contactAction } from "@/lib/contact";
import {
  deliveryDeadline,
  deliveryName,
  deliveryPrice,
} from "@/lib/delivery-texts";
import { useStore } from "@/lib/store";
import type { DeliveryOption, Destination } from "@/lib/types";

const RETRY = "inline-flex min-h-11 cursor-pointer items-center link text-left";

export function Retry({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={RETRY}>
      Tentar de novo
    </button>
  );
}

export function place({ postalCode, city, state }: Destination): string {
  return `${formatPostalCode(postalCode)}, ${city}, ${state}`;
}

function Options({
  options,
  productionDays,
}: {
  options: DeliveryOption[];
  productionDays: number;
}) {
  return (
    <ul className="divide-y border-y text-[0.9375rem]">
      {options.map((option) => (
        <li key={option.id} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="min-w-0 font-semibold wrap-anywhere">
              {deliveryName(option)}
            </span>
            <span className="font-semibold">{deliveryPrice(option)}</span>
          </div>
          <p>{deliveryDeadline(option, productionDays)}</p>
          {option.description ? (
            <p className="text-muted-foreground wrap-anywhere">
              {option.description}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function NoDelivery({
  destination,
  message,
}: {
  destination: Destination;
  message: string;
}) {
  const contact = contactAction(
    useStore(),
    "Entrega",
    `${message}\nEntrega para o CEP ${place(destination)}.`,
  );
  return (
    <p>
      Nenhuma entrega da loja atende este endereço pelo site.{" "}
      {contact ? (
        <a href={contact.href} className="tap underline underline-offset-4">
          Combinar {contact.channel}
        </a>
      ) : null}
    </p>
  );
}

/** As entregas do último orçamento. Sem destino, só a retirada aparece. */
export function DeliveryOptions({
  result,
  message,
}: {
  result: QuoteResult;
  /** Vai para a loja quando nenhuma entrega atende. */
  message: string;
}) {
  const { quote, destination, loading, error, retry } = result;
  if (error) {
    return (
      <div role="alert" className="mt-3 text-[0.9375rem]">
        <p>{error}</p>
        <Retry onClick={retry} />
      </div>
    );
  }
  const options = quote?.deliveryOptions ?? [];
  const nothing = quote && destination && options.length === 0;
  return (
    <div className="mt-3 text-[0.9375rem]" aria-busy={loading}>
      <p role="status" className="empty:hidden">
        {loading
          ? "Calculando…"
          : quote && destination
            ? `Entrega para ${place(destination)}`
            : null}
      </p>
      {options.length > 0 ? (
        <div className="mt-2">
          <Options
            options={options}
            productionDays={quote?.productionDays ?? 0}
          />
        </div>
      ) : null}
      {quote?.carrierFailed ? (
        <div className="mt-2">
          <p>Não deu para calcular o frete da transportadora agora.</p>
          <Retry onClick={retry} />
        </div>
      ) : nothing ? (
        <NoDelivery destination={destination} message={message} />
      ) : null}
    </div>
  );
}

/**
 * Entrega de uma unidade, na página do produto. Só calcula quando a pessoa pede:
 * um resultado que aparecesse sozinho empurraria o botão de compra.
 */
export function ProductDelivery({
  slug,
  variantId,
  message,
}: {
  slug: string;
  variantId: string;
  message: string;
}) {
  const destination = useDestination();
  const [asked, setAsked] = useState(false);
  const input =
    asked && destination
      ? { items: [{ slug, variantId, quantity: 1 }], destination }
      : null;
  const result = useQuote(input);
  return (
    <section aria-label="Entrega" className="mt-6">
      <PostalCodeForm onReady={() => setAsked(true)} />
      {input ? <DeliveryOptions result={result} message={message} /> : null}
    </section>
  );
}
