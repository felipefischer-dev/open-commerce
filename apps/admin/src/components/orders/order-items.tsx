import { formatCents } from "@open-commerce/shared";
import { ImageIcon } from "lucide-react";
import type { ReactNode } from "react";
import { mediaUrl } from "@/lib/api";
import type { Order, OrderItem } from "@/lib/types";

const THUMB_SIZE = 64;

function deliveryPrice(cents: number | null): string {
  if (cents === null) return "A combinar";
  return cents === 0 ? "Grátis" : formatCents(cents);
}

function Item({ item }: { item: OrderItem }) {
  const thumbClass = "size-16 shrink-0 rounded-md border bg-muted";
  return (
    <li className="flex gap-4 p-4">
      {item.thumbUrl ? (
        <img
          src={mediaUrl(item.thumbUrl)}
          alt=""
          width={THUMB_SIZE}
          height={THUMB_SIZE}
          loading="lazy"
          className={`${thumbClass} object-cover`}
        />
      ) : (
        <span
          className={`${thumbClass} grid place-items-center text-muted-foreground`}
        >
          <ImageIcon aria-hidden className="size-6" />
        </span>
      )}
      <div className="min-w-0 flex-1 gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <p className="font-medium wrap-anywhere">{item.name}</p>
          {item.variantLabel ? (
            <p className="text-sm text-muted-foreground wrap-anywhere">
              {item.variantLabel}
            </p>
          ) : null}
          <p className="mt-1 text-sm tabular-nums">
            {item.quantity} × {formatCents(item.unitPriceCents)}
          </p>
        </div>
        <p className="mt-1 shrink-0 font-medium tabular-nums sm:mt-0">
          {formatCents(item.quantity * item.unitPriceCents)}
        </p>
      </div>
    </li>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

export function OrderItems({ order }: { order: Order }) {
  return (
    <section aria-labelledby="order-items">
      <h2 id="order-items" className="text-lg font-semibold">
        Itens
      </h2>
      <div className="mt-3 rounded-lg border bg-card">
        <ul className="divide-y">
          {order.items.map((item) => (
            <Item key={`${item.slug}:${item.variantLabel}`} item={item} />
          ))}
        </ul>
        <dl className="space-y-2 border-t p-4">
          <Line label="Subtotal">{formatCents(order.subtotalCents)}</Line>
          <Line label="Entrega">{deliveryPrice(order.deliveryCents)}</Line>
          <div className="flex justify-between gap-4 text-lg font-semibold">
            <dt>
              {order.deliveryCents === null ? "Total sem a entrega" : "Total"}
            </dt>
            <dd className="tabular-nums">{formatCents(order.totalCents)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
