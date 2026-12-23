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
  "text-[calc(13.4cqw*var(--scale,1))]",
  "text-[calc(10.3cqw*var(--scale,1))]",
  "text-[calc(8.1cqw*var(--scale,1))]",
  "text-[max(0.9375rem,calc(6.25cqw*var(--scale,1)))]",
] as const;

const COLUMNS = [
  "",
  "grid-cols-[7fr_3fr]",
  "grid-cols-[6fr_4fr]",
  "grid-cols-[4fr_3fr_3fr]",
];

/** Rótulo: a cor da marca toma a abertura, com a frase enorme. */
export function LabelPreview({ content }: { content: PreviewContent }) {
  const { title, photo, action } = content;
  const products = content.products.slice(0, 3);

  return (
    <>
      <div className="bg-(--brand) text-(--brand-foreground)">
        <PreviewHeader
          content={content}
          className="px-11 py-5"
          nameClassName="text-[max(0.9375rem,3cqw)] font-extrabold"
        />
        <div
          className={cn(
            "grid gap-11 px-11 pt-3 pb-11",
            photo
              ? "min-h-152 grid-cols-[1.25fr_1fr]"
              : "min-h-105 [--scale:1.15]",
          )}
        >
          <div className="flex min-w-0 flex-col justify-between gap-9">
            <PreviewTitle
              text={title}
              theme={StoreTheme.LABEL}
              className={cn(
                TITLE[headlineSize(title)],
                "leading-[0.88] font-extrabold tracking-[-0.01em]",
              )}
            />
            <div className="flex items-center gap-6">
              <PreviewButton className="shrink-0 rounded-full border-transparent bg-(--brand-foreground) font-bold text-(--brand)">
                {action}
              </PreviewButton>
              <PreviewIntro content={content} className="min-w-0" />
            </div>
          </div>
          {photo ? (
            <div className="relative">
              <PreviewPhoto
                src={photo}
                className="absolute inset-0 h-full rounded-t-[15.6cqw]"
              />
            </div>
          ) : null}
        </div>
      </div>
      {products.length > 0 ? (
        <div className="px-11 pt-20 pb-14">
          <p
            className={cn(
              DISPLAY,
              "mb-6 text-[max(1.125rem,7.2cqw)] leading-[0.92] font-extrabold",
            )}
          >
            Produtos
          </p>
          <div className={cn("grid gap-5", COLUMNS[products.length])}>
            {products.map((product, index) => (
              <div key={product.id} className="min-w-0">
                <PreviewPhoto
                  src={product.photo}
                  className={cn(
                    "h-117",
                    index === 0 && "rounded-tr-[10.9cqw]",
                    index > 0 &&
                      index === products.length - 1 &&
                      "rounded-br-[10.9cqw]",
                  )}
                />
                <PreviewName
                  product={product}
                  className="pt-4"
                  nameClassName="font-(family-name:--font-display) text-[max(0.9375rem,3cqw)] leading-none font-extrabold"
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
