import { RatingStars } from "@/components/rating-stars";
import { TestimonialAvatar } from "@/components/testimonial-avatar";
import { ARRIVAL_LABELS } from "@/lib/testimonial-texts";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Vitrine: painel com a foto encostada no canto. Bancada: quem falou de um
 * lado, o texto do outro. Rótulo: o nome grande vem antes do texto.
 */
export function TestimonialCard({
  testimonial,
  single,
  className,
}: {
  testimonial: Testimonial;
  /** Sozinho, tem a largura toda: a letra cresce. */
  single: boolean;
  className?: string;
}) {
  const { name, text, rating, source } = testimonial;
  return (
    <li
      className={cn(
        "min-w-0 showcase:bg-surface workbench:border-t workbench:py-7 workbench:lg:py-9",
        className,
      )}
    >
      <figure className="flex h-full flex-col showcase:justify-between workbench:gap-5 workbench:lg:grid workbench:lg:grid-cols-[1fr_1.7fr] workbench:lg:gap-12 label:gap-5">
        <div className="flex min-w-0 flex-col gap-3 showcase:px-(--side) showcase:pt-6 showcase:pb-8 showcase:md:px-7 showcase:md:pt-7">
          {rating === null ? null : <RatingStars rating={rating} />}
          <blockquote
            className={cn(
              "max-w-[62ch] whitespace-pre-line wrap-anywhere workbench:text-lg workbench:lg:text-xl workbench:lg:leading-relaxed",
              single &&
                "showcase:text-lg showcase:lg:text-2xl showcase:lg:leading-snug label:text-lg label:lg:text-2xl label:lg:leading-snug",
            )}
          >
            {text}
          </blockquote>
        </div>
        <figcaption className="flex items-center gap-4 workbench:lg:order-first workbench:lg:items-start label:order-first">
          <TestimonialAvatar testimonial={testimonial} />
          <span className="min-w-0 showcase:py-2 showcase:pr-4">
            <span className="block font-semibold wrap-anywhere label:title-small">
              {name}
            </span>
            <span className="block text-sm text-muted-foreground workbench:text-[0.9375rem] label:mt-1 label:text-[0.9375rem]">
              {ARRIVAL_LABELS[source]}
            </span>
          </span>
        </figcaption>
      </figure>
    </li>
  );
}
