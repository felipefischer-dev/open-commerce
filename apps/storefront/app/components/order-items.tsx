import { formatCents } from "@open-commerce/shared";
import { Thumb } from "@/components/cart-line";
import type { OrderItem } from "@/lib/types";

/** Os itens para conferir: aqui não se muda nada. */
export function OrderItems({
  items,
}: {
  items: readonly (OrderItem & { id: string })[];
}) {
  return (
    <ul className="divide-y border-y">
      {items.map((item) => (
        <li
          key={item.id}
          className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3.5 py-3.5"
        >
          <Thumb item={item} />
          <div className="min-w-0 text-[0.9375rem]">
            <p className="leading-snug font-semibold wrap-anywhere">
              {item.name}
            </p>
            {item.variantLabel ? (
              <p className="text-muted-foreground wrap-anywhere">
                {item.variantLabel}
              </p>
            ) : null}
            <p className="mt-1 flex flex-wrap justify-between gap-x-4 tabular-nums">
              <span>
                {item.quantity} × {formatCents(item.unitPriceCents)}
              </span>
              <span className="font-semibold">
                <span className="sr-only">Total do item: </span>
                {formatCents(item.unitPriceCents * item.quantity)}
              </span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
