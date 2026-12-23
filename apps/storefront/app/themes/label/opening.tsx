import { headlineSize } from "@open-commerce/shared";
import { FitText } from "@/components/fit-text";
import { Photo } from "@/components/photo";
import { fillsOpening } from "@/lib/home";
import { cn } from "@/lib/utils";
import { HEADLINE } from "../headline";
import { growsWithScreen } from "../parts";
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
        <h1>
          <FitText
            text={title}
            className={cn(
              "display headline",
              HEADLINE[headlineSize(title)],
              !photo && "lg:[--headline-scale:1.15]",
            )}
          />
        </h1>
        <div className="flex flex-col gap-x-6.5 gap-y-5 md:flex-row md:items-center">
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
          slots={{
            phone: { ratio: 0.96, vw: 100 },
            desktop: { ratio: 0.85, vw: 42 },
          }}
          fill={fillsOpening(photo)}
          eager
          className={cn(
            "h-85 rounded-t-[11.25rem] md:h-120 lg:h-[min(47.7cqw,38.125rem)] lg:rounded-t-[12.5rem]",
            growsWithScreen(photo.image),
          )}
        />
      ) : null}
    </section>
  );
}
