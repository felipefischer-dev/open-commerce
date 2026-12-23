import { Photo } from "@/components/photo";
import { headlineSize } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { HEADLINE } from "../headline";
import type { OpeningProps } from "../types";

/** Foto larga, com a frase em um painel que entra pelo canto dela. */
export function WorkbenchOpening({
  title,
  photo,
  children,
  action,
}: OpeningProps) {
  return (
    <section>
      {photo ? (
        <Photo
          image={photo.image}
          alt={photo.alt}
          slotRatio={2}
          sizes="100vw"
          eager
          className="h-75 object-[50%_42%] md:h-110 lg:h-[max(40rem,40cqw)]"
        />
      ) : null}
      <div
        className={cn(
          "px-(--gutter)",
          photo
            ? "relative pt-7 lg:-mt-37 lg:w-fit lg:max-w-[calc(var(--gutter)+40rem)] lg:bg-background lg:pt-11 lg:pr-16"
            : "bg-surface py-14 [--headline-scale:1.1] lg:py-28 lg:[--headline-scale:1.4]",
        )}
      >
        <h1
          className={cn(
            "display headline",
            HEADLINE[headlineSize(title)],
            !photo && "max-w-[20ch]",
          )}
        >
          {title}
        </h1>
        <div className="mt-4 flex max-w-150 flex-col gap-4 text-muted-foreground empty:hidden lg:mt-6">
          {children}
        </div>
        <div className="mt-6 empty:hidden">{action}</div>
      </div>
    </section>
  );
}
