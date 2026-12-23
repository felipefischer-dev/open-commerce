import { type StoreTheme, widestWord } from "@open-commerce/shared";
import type { CSSProperties } from "react";
import { mediaUrl } from "@/lib/api";
import type { PreviewContent, PreviewProduct } from "@/lib/store-preview";
import { cn } from "@/lib/utils";

export const DISPLAY = "font-(family-name:--font-display) wrap-anywhere";

/**
 * Título com texto da loja: `className` traz o tamanho, e a letra diminui até a
 * maior palavra caber na coluna, como na loja.
 */
export function PreviewTitle({
  text,
  theme,
  column,
  className,
  textClassName,
}: {
  text: string;
  theme: StoreTheme;
  /** Largura da coluna, quando ela acompanha o texto e não se pode medir. */
  column?: string;
  className: string;
  textClassName?: string;
}) {
  const style = {
    "--word": widestWord(text, theme),
    "--column": column,
  } as CSSProperties;
  return (
    <p className={cn(DISPLAY, className)}>
      <span className={cn("block", !column && "@container")}>
        <span
          style={style}
          className={cn(
            "block text-[max(0.625rem,min(1em,var(--column,100cqw)/var(--word)))]",
            textClassName,
          )}
        >
          {text}
        </span>
      </span>
    </p>
  );
}

export function PreviewHeader({
  content,
  className,
  nameClassName,
}: {
  content: PreviewContent;
  className: string;
  nameClassName: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-10", className)}>
      {content.logo ? (
        <img
          src={mediaUrl(content.logo)}
          alt=""
          className="h-auto max-h-13 w-auto max-w-60 object-contain"
        />
      ) : (
        <p
          className={cn(
            "min-w-0 truncate font-(family-name:--font-display)",
            nameClassName,
            "leading-tight",
          )}
        >
          {content.name}
        </p>
      )}
      {/* O menu ficaria ilegível: basta marcar o lugar dele. */}
      <div className="flex shrink-0 gap-7">
        {["a", "b", "c"].map((key) => (
          <div
            key={key}
            className="h-[max(1.5px,0.35cqw)] w-14 bg-current opacity-60"
          />
        ))}
      </div>
    </div>
  );
}

/** A foto preenche o espaço; sem foto, fica um painel discreto. */
export function PreviewPhoto({
  src,
  className,
}: {
  src: string | null;
  className: string;
}) {
  return src ? (
    <img
      src={mediaUrl(src)}
      alt=""
      className={cn("block w-full bg-(--surface) object-cover", className)}
    />
  ) : (
    <div className={cn("w-full bg-(--surface)", className)} />
  );
}

export function PreviewButton({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "w-fit max-w-full rounded-(--radius) border border-(--primary-border) bg-primary px-7 py-3.5 text-center leading-tight font-semibold text-primary-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Texto de apoio e, quando ele abre a loja, o único produto. */
export function PreviewIntro({
  content: { intro, single },
  className,
}: {
  content: PreviewContent;
  className?: string;
}) {
  if (!intro && !single) return null;
  return (
    <div className={className}>
      {intro ? (
        <p className="line-clamp-2 wrap-anywhere @max-md:hidden">{intro}</p>
      ) : null}
      {single ? <PreviewName product={single} className="mt-3" /> : null}
    </div>
  );
}

export function PreviewName({
  product,
  className,
  nameClassName,
}: {
  product: PreviewProduct;
  className?: string;
  nameClassName?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className={cn("truncate font-medium", nameClassName)}>
        {product.name}
      </p>
      <p className="mt-1 truncate font-semibold">{product.price}</p>
    </div>
  );
}
