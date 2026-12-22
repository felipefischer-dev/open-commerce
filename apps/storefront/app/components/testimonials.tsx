import { useId } from "react";
import { TestimonialCard } from "@/components/testimonial-card";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Um ou dois não deixam colunas vazias ao lado. */
function columns(count: number): string {
  if (count === 1) return "max-w-prose";
  if (count === 2) return "max-w-4xl sm:grid-cols-2";
  return "sm:grid-cols-2 lg:grid-cols-3";
}

export function Testimonials({
  testimonials,
}: {
  testimonials: Testimonial[];
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="mt-16 sm:mt-20">
      <h2
        id={id}
        className="font-display text-xl font-semibold atelier:text-3xl atelier:font-normal market:text-3xl market:font-extrabold"
      >
        Depoimentos de clientes
      </h2>
      <p className="mt-1 text-muted-foreground">
        Mensagens que recebemos, escolhidas pela loja.
      </p>
      <ul
        className={cn(
          "mt-6 grid gap-x-6 gap-y-8 atelier:gap-x-10 atelier:gap-y-12 market:gap-3 market:lg:gap-4",
          columns(testimonials.length),
        )}
      >
        {testimonials.map((testimonial) => (
          <TestimonialCard key={testimonial.id} testimonial={testimonial} />
        ))}
      </ul>
    </section>
  );
}
