import type { ProductSpec } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SpecSheet({
  specs,
  className,
}: {
  specs: ProductSpec[];
  className?: string;
}) {
  if (specs.length === 0) return null;
  return (
    <dl
      className={cn(
        "border-t text-[0.9375rem] workbench:border-t-2 workbench:border-foreground",
        className,
      )}
    >
      {specs.map(({ name, value }) => (
        <div
          key={`${name}: ${value}`}
          className="grid grid-cols-[minmax(6rem,30%)_minmax(0,1fr)] gap-x-4 border-b py-2.5"
        >
          <dt className="text-muted-foreground wrap-anywhere">{name}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
