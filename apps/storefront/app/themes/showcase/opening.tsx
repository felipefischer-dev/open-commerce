import { headlineSize, OPENING_SECOND_RATIO } from "@open-commerce/shared";
import { Link } from "react-router";
import { FitText } from "@/components/fit-text";
import { Photo } from "@/components/photo";
import { fillsOpening } from "@/lib/home";
import { cn } from "@/lib/utils";
import { HEADLINE } from "../headline";
import { growsWithScreen } from "../parts";
import type { OpeningProps } from "../types";

/** Fotos encostadas na borda, com o texto em um painel no meio delas. */
export function ShowcaseOpening({
  title,
  photo,
  second = null,
  children,
  action,
}: OpeningProps) {
  const headline = cn("display headline", HEADLINE[headlineSize(title)]);

  if (!photo) {
    return (
      <section className="flex flex-col justify-between gap-12 px-(--gutter) py-12 on-brand [--headline-scale:1.1] lg:min-h-136 lg:py-14 lg:[--headline-scale:1.5]">
        <h1>
          <FitText
            text={title}
            className={cn(headline, "max-w-[max(17ch,calc(var(--word)*1em))]")}
          />
        </h1>
        <div className="flex flex-col gap-x-16 gap-y-7 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5 text-lg">{children}</div>
          <div className="shrink-0">{action}</div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={cn(
        "grid gap-1.5 lg:grid-cols-[1.45fr_1fr]",
        second
          ? "lg:grid-rows-[minmax(20.625rem,auto)_minmax(20.625rem,1fr)]"
          : "lg:grid-rows-[minmax(38rem,auto)]",
      )}
    >
      <div
        className={cn(
          "relative h-100 lg:h-auto",
          growsWithScreen(photo.image),
          second && "lg:row-span-2",
        )}
      >
        <Photo
          image={photo.image}
          alt={photo.alt}
          slots={{
            phone: { ratio: 0.9, vw: 100 },
            desktop: { ratio: 1.1, vw: 60 },
          }}
          fill={fillsOpening(photo)}
          eager
          className="absolute inset-0 h-full object-[50%_40%]"
        />
      </div>
      <div className="flex min-w-0 flex-col items-start justify-between gap-6 bg-surface px-(--side) pt-7 pb-8 lg:gap-8 lg:p-11 lg:pb-10">
        <h1 className="w-full">
          <FitText text={title} className={headline} />
        </h1>
        <div className="flex w-full flex-col items-start gap-5 text-muted-foreground lg:gap-6">
          {children}
          {action}
        </div>
      </div>
      {second ? (
        <Link
          to={`/produtos/${second.slug}`}
          className="relative hidden lg:block"
        >
          {/* Fora da tela no celular: "lazy" evita baixar à toa. */}
          <Photo
            image={second.image}
            alt={second.alt}
            slots={{
              phone: { ratio: OPENING_SECOND_RATIO, vw: 41 },
              desktop: { ratio: OPENING_SECOND_RATIO, vw: 41 },
            }}
            className="absolute inset-0 h-full"
          />
        </Link>
      ) : null}
    </section>
  );
}
