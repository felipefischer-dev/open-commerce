import {
  formatCents,
  PRODUCT_AVAILABILITY_LABELS,
  ProductAvailability,
} from "@open-commerce/shared";
import { ImageIcon } from "lucide-react";
import { Link } from "react-router";
import { StatusBadge } from "@/components/products/status-badge";
import { mediaUrl } from "@/lib/api";
import type { ProductSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const THUMB_SIZE = 64;
const count = new Intl.NumberFormat("pt-BR");

function priceText({ minPriceCents, maxPriceCents }: ProductSummary): string {
  const min = formatCents(minPriceCents);
  return minPriceCents === maxPriceCents
    ? min
    : `${min} a ${formatCents(maxPriceCents)}`;
}

function stockText({ totalStock }: ProductSummary): string {
  if (totalStock === null) {
    return PRODUCT_AVAILABILITY_LABELS[ProductAvailability.MADE_TO_ORDER];
  }
  return totalStock === 0
    ? "Esgotado"
    : `${count.format(totalStock)} em estoque`;
}

export function ProductRow({ product }: { product: ProductSummary }) {
  const thumbClass = "size-16 shrink-0 rounded-md border bg-muted";
  return (
    <Link
      to={`/produtos/${product.id}`}
      className="flex items-center gap-4 rounded-md px-3 py-3 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      {product.thumbUrl ? (
        <img
          src={mediaUrl(product.thumbUrl)}
          alt=""
          width={THUMB_SIZE}
          height={THUMB_SIZE}
          loading="lazy"
          className={cn(thumbClass, "object-cover")}
        />
      ) : (
        <span
          className={cn(
            thumbClass,
            "grid place-items-center text-muted-foreground",
          )}
        >
          <ImageIcon aria-hidden className="size-6" />
        </span>
      )}
      <span className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[minmax(0,1fr)_6rem_11rem_8rem] sm:items-center sm:gap-4">
        <span className="line-clamp-2 font-medium wrap-anywhere">
          {product.name}
        </span>
        <StatusBadge status={product.status} />
        <span className="text-sm tabular-nums sm:text-right">
          {priceText(product)}
        </span>
        <span
          className={cn(
            "text-sm sm:text-right",
            product.totalStock === 0
              ? "font-medium text-destructive"
              : "text-muted-foreground",
          )}
        >
          {stockText(product)}
        </span>
      </span>
    </Link>
  );
}
