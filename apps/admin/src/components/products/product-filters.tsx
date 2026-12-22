import { ProductStatus } from "@open-commerce/shared";
import { FormField } from "@/components/form-field";

export interface ProductFilter {
  search: string;
  status: ProductStatus | null;
}

const STATUS_FILTERS: { status: ProductStatus | null; label: string }[] = [
  { status: null, label: "Todos" },
  { status: ProductStatus.PUBLISHED, label: "Publicados" },
  { status: ProductStatus.DRAFT, label: "Rascunhos" },
];

export function ProductFilters({
  filter,
  onChange,
}: {
  filter: ProductFilter;
  onChange: (filter: ProductFilter) => void;
}) {
  return (
    <search className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="sm:w-80">
        <FormField
          label="Buscar por nome"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          value={filter.search}
          onChange={(event) =>
            onChange({ ...filter, search: event.target.value })
          }
        />
      </div>
      <fieldset className="flex rounded-md border border-input bg-card">
        <legend className="sr-only">Situação</legend>
        {STATUS_FILTERS.map(({ status, label }) => (
          <label
            key={label}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-sm px-3 text-sm font-medium text-muted-foreground has-checked:bg-accent has-checked:text-accent-foreground has-checked:underline has-checked:underline-offset-4 has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name="status"
              className="sr-only"
              checked={filter.status === status}
              onChange={() => onChange({ ...filter, status })}
            />
            {label}
          </label>
        ))}
      </fieldset>
    </search>
  );
}
