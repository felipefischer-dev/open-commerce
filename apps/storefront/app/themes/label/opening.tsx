import { Photo } from "@/components/photo";
import { headlineSize } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { HEADLINE } from "../headline";
import type { OpeningProps } from "../types";

/** A cor da marca toma a abertura, com a frase do tamanho de um rótulo. */
export function LabelOpening({ title, photo, children, action }: OpeningProps) {
  return (
    <section
      className={cn(
        "grid gap-6 px-(--gutter) pt-1.5 on-brand lg:gap-11 lg:pt-3 lg:pb-11",
        photo ? "lg:grid-cols-[1.25fr_1fr]" : "pb-10",
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col justify-between gap-5 lg:gap-9",
          !photo && "lg:min-h-105",
        )}
      >
        <h1
          className={cn(
            "max-w-full display headline",
            HEADLINE[headlineSize(title)],
            !photo && "lg:[--headline-scale:1.15]",
          )}
        >
          {title}
        </h1>
        <div className="flex flex-col gap-x-6.5 gap-y-5 empty:hidden md:flex-row md:items-center">
          {action ? <div className="shrink-0">{action}</div> : null}
          <div className="flex max-w-[34ch] flex-col gap-3 text-lg leading-snug empty:hidden lg:text-[1.1875rem]">
            {children}
          </div>
        </div>
      </div>
      {photo ? (
        <Photo
          image={photo.image}
          alt={photo.alt}
          slotRatio={0.85}
          sizes="(min-width: 64rem) 42vw, 100vw"
          eager
          className="h-85 rounded-t-[11.25rem] md:h-120 lg:h-152.5 lg:rounded-t-[12.5rem]"
        />
      ) : null}
    </section>
  );
}
