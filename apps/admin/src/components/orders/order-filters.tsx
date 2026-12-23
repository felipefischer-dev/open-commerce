import { ORDER_STATUS_LABELS, OrderStatus } from "@open-commerce/shared";
import { FormField, SelectField } from "@/components/form-field";
import { countAll, parseStatus, SEARCH_MAX_LENGTH } from "@/lib/order-filter";
import type { OrderPageData } from "@/lib/types";

const count = new Intl.NumberFormat("pt-BR");
const STATUSES: readonly (OrderStatus | null)[] = [
  null,
  ...Object.values(OrderStatus),
];

function labelOf(status: OrderStatus | null): string {
  return status === null ? "Todos" : ORDER_STATUS_LABELS[status];
}

export function OrderFilters({
  text,
  status,
  counts,
  onSearch,
  onFilter,
}: {
  text: string;
  status: OrderStatus | null;
  /** Só depois da primeira leitura. */
  counts: OrderPageData["counts"] | undefined;
  onSearch: (text: string) => void;
  onFilter: (status: OrderStatus | null) => void;
}) {
  function countOf(value: OrderStatus | null): string | null {
    if (!counts) return null;
    return count.format(value === null ? countAll(counts) : counts[value]);
  }

  return (
    <search className="mt-6 space-y-4">
      <div className="sm:max-w-md">
        <FormField
          label="Buscar por número, nome ou e-mail"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={SEARCH_MAX_LENGTH}
          value={text}
          onChange={(event) => onSearch(event.target.value)}
        />
      </div>
      <div className="sm:hidden">
        <SelectField
          label="Situação"
          value={status ?? ""}
          onChange={(event) => onFilter(parseStatus(event.target.value))}
        >
          {STATUSES.map((value) => (
            <option key={value} value={value ?? ""}>
              {labelOf(value)}
              {counts ? ` (${countOf(value)})` : ""}
            </option>
          ))}
        </SelectField>
      </div>
      <fieldset className="hidden flex-wrap gap-2 sm:flex">
        <legend className="sr-only">Situação</legend>
        {STATUSES.map((value) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium text-muted-foreground has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="order-status"
              className="sr-only"
              checked={status === value}
              onChange={() => onFilter(value)}
            />
            {labelOf(value)}
            <span className="tabular-nums">{countOf(value)}</span>
          </label>
        ))}
      </fieldset>
    </search>
  );
}
