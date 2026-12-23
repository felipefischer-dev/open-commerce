import { formatCents } from "@open-commerce/shared";
import { deliveryPrice } from "@/lib/delivery-texts";

/** Subtotal, entrega e total. Sem a entrega escolhida, não existe total. */
export function OrderTotals({
  subtotalCents,
  delivery,
  totalCents = subtotalCents + (delivery?.priceCents ?? 0),
  busy = false,
}: {
  subtotalCents: number;
  /** null: ainda não foi escolhida. */
  delivery: { priceCents: number | null } | null;
  /** O do pedido, quando ele já existe. */
  totalCents?: number;
  busy?: boolean;
}) {
  const arranged = delivery?.priceCents === null;
  return (
    <>
      <dl aria-busy={busy} className="mt-4 grid gap-2 tabular-nums">
        <div className="flex justify-between gap-4">
          <dt>Subtotal</dt>
          <dd>{formatCents(subtotalCents)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Entrega</dt>
          <dd className="text-right">
            {delivery ? deliveryPrice(delivery) : "Escolha a forma de entrega"}
          </dd>
        </div>
        {delivery ? (
          <div className="flex items-baseline justify-between gap-4 border-t pt-3 text-xl font-semibold">
            <dt>{arranged ? "Total sem a entrega" : "Total"}</dt>
            <dd>{formatCents(totalCents)}</dd>
          </div>
        ) : null}
      </dl>
      {arranged ? (
        <p className="mt-2 text-[0.9375rem]">
          A entrega não está no total. O valor e o horário são combinados com a
          loja.
        </p>
      ) : null}
    </>
  );
}
