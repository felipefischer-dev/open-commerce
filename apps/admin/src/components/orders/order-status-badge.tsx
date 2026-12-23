import { ORDER_STATUS_LABELS, OrderStatus } from "@open-commerce/shared";
import {
  Ban,
  CheckCheck,
  CircleDollarSign,
  Clock,
  type LucideIcon,
  Package,
  Store,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<OrderStatus, LucideIcon> = {
  [OrderStatus.AWAITING_PAYMENT]: Clock,
  [OrderStatus.PAID]: CircleDollarSign,
  [OrderStatus.PREPARING]: Package,
  [OrderStatus.READY]: Store,
  [OrderStatus.SHIPPED]: Truck,
  [OrderStatus.DELIVERED]: CheckCheck,
  [OrderStatus.CANCELED]: Ban,
};

/** Quem espera a loja fica em destaque; o resto recua. */
const COLORS: Record<OrderStatus, string> = {
  [OrderStatus.AWAITING_PAYMENT]: "text-muted-foreground",
  [OrderStatus.PAID]: "font-semibold text-foreground",
  [OrderStatus.PREPARING]: "font-medium text-foreground",
  [OrderStatus.READY]: "font-medium text-foreground",
  [OrderStatus.SHIPPED]: "font-medium text-foreground",
  [OrderStatus.DELIVERED]: "font-medium text-success",
  [OrderStatus.CANCELED]: "text-muted-foreground",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const Icon = ICONS[status];
  return (
    <span className={cn("inline-flex gap-1.5 text-sm", COLORS[status])}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
