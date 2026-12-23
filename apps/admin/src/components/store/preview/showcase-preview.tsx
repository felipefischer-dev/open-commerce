import { headlineSize, StoreTheme } from "@open-commerce/shared";
import type { PreviewContent } from "@/lib/store-preview";
import { cn } from "@/lib/utils";
import {
  DISPLAY,
  PreviewButton,
  PreviewHeader,
  PreviewIntro,
  PreviewName,
  PreviewPhoto,
  PreviewTitle,
} from "./parts";

const TITLE = [
  "text-[max(0.8125rem,calc(4.7cqw*var(--scale,1)))]",
  "text-[max(0.8125rem,calc(4.1cqw*var(--scale,1)))]",
  "text-[max(0.75rem,calc(3.45cqw*var(--scale,1)))]",
  "text-[max(0.6875rem,calc(3cqw*var(--scale,1)))]",
] as const;

const COLUMNS = ["", "grid-cols-[2fr_1fr]", "grid-cols-2", "grid-cols-3"];

/** Vitrine: fotos encostadas, com o texto em um painel no meio delas. */
export function ShowcasePreview({ content }: { content: PreviewContent }) {
  const { title, photo, second, action } = content;
  const products = content.products.slice(0, 3);
  const heading = cn(
    TITLE[headlineSize(title)],
    "leading-[1.05] font-semibold tracking-tight",
  );

  return (
    <>
      <PreviewHeader
        content={content}
        className="px-10 py-5"
        nameClassName="text-[max(0.8125rem,2.1cqw)] font-bold tracking-tight"
      />
      {photo ? (
        <div
          className={cn(
            "grid grid-cols-[1.45fr_1fr] gap-1.5",
            second
              ? "grid-rows-[minmax(--spacing(82),auto)_--spacing(82)]"
              : "grid-rows-[minmax(--spacing(150),auto)]",
          )}
        >
          <div className={cn("relative", second && "row-span-2")}>
            <PreviewPhoto src={photo} className="absolute inset-0 h-full" />
          </div>
          <div className="flex min-w-0 flex-col justify-between gap-6 bg-(--surface) p-11 pb-10">
            <PreviewTitle
              text={title}
              theme={StoreTheme.SHOWCASE}
              className={heading}
            />
            <div className="text-muted-foreground">
              <PreviewIntro content={content} className="mb-6" />
              <PreviewButton>{action}</PreviewButton>
            </div>
          </div>
          {second ? <PreviewPhoto src={second} className="h-full" /> : null}
        </div>
      ) : (
        <div className="flex min-h-120 flex-col justify-between gap-10 bg-(--brand) px-10 py-14 text-(--brand-foreground)">
          <PreviewTitle
            text={title}
            theme={StoreTheme.SHOWCASE}
            className={cn(heading, "max-w-[17ch] [--scale:1.5]")}
          />
          <div className="flex items-end justify-between gap-10">
            <PreviewIntro content={content} className="min-w-0" />
            <PreviewButton className="shrink-0 border-transparent bg-(--brand-foreground) text-(--brand)">
              {action}
            </PreviewButton>
          </div>
        </div>
      )}
      {products.length > 0 ? (
        <div className="px-10 pt-16 pb-14">
          <p
            className={cn(
              DISPLAY,
              "mb-7 text-[max(0.8125rem,2.7cqw)] leading-tight font-semibold tracking-tight",
            )}
          >
            Produtos
          </p>
          <div className={cn("grid gap-1.5", COLUMNS[products.length])}>
            {products.map((product) => (
              <div key={product.id} className="min-w-0">
                <PreviewPhoto
                  src={product.photo}
                  className={
                    products.length === 3 ? "aspect-4/5" : "aspect-square"
                  }
                />
                <PreviewName product={product} className="pt-3 pr-3" />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
