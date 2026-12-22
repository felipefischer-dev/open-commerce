import { PRODUCT_STATUS_LABELS, ProductStatus } from "@open-commerce/shared";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: ProductStatus }) {
  const published = status === ProductStatus.PUBLISHED;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 text-sm",
        published ? "font-medium text-success" : "text-muted-foreground",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full border border-current",
          published && "bg-current",
        )}
      />
      {PRODUCT_STATUS_LABELS[status]}
    </span>
  );
}
