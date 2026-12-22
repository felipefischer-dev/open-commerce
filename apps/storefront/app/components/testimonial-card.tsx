import { RatingStars } from "@/components/rating-stars";
import { TestimonialAvatar } from "@/components/testimonial-avatar";
import { ARRIVAL_LABELS } from "@/lib/testimonial-texts";
import type { Testimonial } from "@/lib/types";

export function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  const { name, text, rating, source } = testimonial;
  return (
    <li className="min-w-0 border-t pt-5 atelier:border-t-0 atelier:pt-0 market:rounded-lg market:border-2 market:border-foreground market:p-4">
      <figure className="flex h-full flex-col gap-4">
        {rating === null ? null : <RatingStars rating={rating} />}
        <blockquote className="leading-relaxed whitespace-pre-line wrap-anywhere atelier:font-display atelier:text-xl atelier:leading-snug">
          {text}
        </blockquote>
        <figcaption className="flex items-center gap-3 market:mt-auto">
          <TestimonialAvatar testimonial={testimonial} />
          <span className="min-w-0">
            <span className="block font-medium wrap-anywhere market:font-bold">
              {name}
            </span>
            <span className="block text-sm text-muted-foreground">
              {ARRIVAL_LABELS[source]}
            </span>
          </span>
        </figcaption>
      </figure>
    </li>
  );
}
