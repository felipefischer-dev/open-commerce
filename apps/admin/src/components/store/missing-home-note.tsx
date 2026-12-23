import type { MissingHomeItem } from "@/lib/store-form";

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });

export function MissingHomeNote({ missing }: { missing: MissingHomeItem[] }) {
  if (missing.length === 0) return null;
  const parts = listFormat.formatToParts(missing.map(({ label }) => label));

  return (
    <p className="mt-6 rounded-md border border-input bg-card px-4 py-1 text-sm">
      Sua loja passa mais confiança com:{" "}
      {parts.map(({ type, value }) => {
        const item = missing.find(({ label }) => label === value);
        return type === "element" && item ? (
          <a
            key={value}
            href={`#${item.section}`}
            className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {value}
          </a>
        ) : (
          value
        );
      })}
      .
    </p>
  );
}
