import { headlineSize, StoreTheme } from "@open-commerce/shared";
import type { PreviewContent } from "@/lib/store-preview";
import { cn } from "@/lib/utils";
import {
  PreviewButton,
  PreviewHeader,
  PreviewIntro,
  PreviewPhoto,
  PreviewTitle,
} from "./parts";

const TITLE = [
  "text-[max(0.8125rem,calc(4.4cqw*var(--scale,1)))]",
  "text-[max(0.8125rem,calc(3.6cqw*var(--scale,1)))]",
  "text-[max(0.75rem,calc(3.3cqw*var(--scale,1)))]",
  "text-[max(0.6875rem,calc(3cqw*var(--scale,1)))]",
] as const;

/** Bancada: a frase entra pelo canto da foto, e cada peça vem com a ficha. */
export function WorkbenchPreview({ content }: { content: PreviewContent }) {
  const { title, photo, action } = content;
  const [piece] = content.products;

  return (
    <>
      <PreviewHeader
        content={content}
        className="px-14 py-6"
        nameClassName="text-[max(0.8125rem,2cqw)] font-semibold"
      />
      {photo ? <PreviewPhoto src={photo} className="h-150" /> : null}
      <div
        className={cn(
          "px-14",
          photo
            ? "relative -mt-34 w-fit max-w-[60%] bg-background pt-11 pr-16"
            : "bg-(--surface) py-24 [--scale:1.4]",
        )}
      >
        <PreviewTitle
          text={title}
          theme={StoreTheme.WORKBENCH}
          column={photo ? "calc(60cqw - var(--spacing) * 30)" : undefined}
          className={cn(
            TITLE[headlineSize(title)],
            "leading-[1.14] font-medium",
          )}
        />
        <PreviewIntro
          content={content}
          className="mt-5 max-w-150 text-muted-foreground"
        />
        <PreviewButton className="mt-6 font-medium">{action}</PreviewButton>
      </div>
      {piece ? (
        <div className="mt-20 mb-16 grid grid-cols-[1.7fr_1fr] items-end">
          <PreviewPhoto src={piece.photo} className="h-130" />
          <div className="min-w-0 pr-14 pl-12">
            <PreviewTitle
              text={piece.name}
              theme={StoreTheme.WORKBENCH}
              textClassName="line-clamp-2"
              className="text-[max(0.75rem,2.7cqw)] leading-tight font-medium"
            />
            {/* A ficha ficaria ilegível neste tamanho: só as linhas dela. */}
            <div className="mt-5 border-t-[max(1px,0.16cqw)] border-foreground">
              {["w-3/5", "w-4/5", "w-1/2"].map((width) => (
                <div
                  key={width}
                  className="grid grid-cols-[1fr_2fr] gap-4 border-b border-(--border) py-4"
                >
                  <div className="h-[max(1.5px,0.4cqw)] w-4/5 bg-muted-foreground opacity-50" />
                  <div
                    className={cn(
                      "h-[max(1.5px,0.4cqw)] bg-foreground opacity-60",
                      width,
                    )}
                  />
                </div>
              ))}
            </div>
            <p className="mt-5 text-[max(0.6875rem,1.8cqw)] font-semibold">
              {piece.price}
            </p>
          </div>
        </div>
      ) : (
        <div className="h-16" />
      )}
    </>
  );
}
