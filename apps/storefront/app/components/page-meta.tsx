import { storeName, useStore } from "@/lib/store";

/** Título e descrição da página. O React leva as tags para o head. */
export function PageMeta({
  title,
  description,
  canonical,
  noIndex = false,
}: {
  title?: string;
  description?: string;
  canonical?: string;
  noIndex?: boolean;
}) {
  const name = storeName(useStore());
  return (
    <>
      <title>{title ? `${title} | ${name}` : name}</title>
      {description ? <meta name="description" content={description} /> : null}
      {canonical ? <link rel="canonical" href={canonical} /> : null}
      {noIndex ? <meta name="robots" content="noindex" /> : null}
    </>
  );
}
