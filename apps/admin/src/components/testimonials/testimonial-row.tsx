import { TESTIMONIAL_SOURCE_LABELS } from "@open-commerce/shared";
import { EyeOff } from "lucide-react";
import { Link } from "react-router";
import { RatingStars } from "@/components/testimonials/rating-stars";
import { TestimonialAvatar } from "@/components/testimonials/testimonial-avatar";
import { VisibilityButton } from "@/components/testimonials/visibility-button";
import { Button } from "@/components/ui/button";
import type { Testimonial } from "@/lib/types";

export function TestimonialRow({ testimonial }: { testimonial: Testimonial }) {
  const { id, name, text, rating, source, visible } = testimonial;
  return (
    <li className="flex gap-4 p-4">
      <TestimonialAvatar testimonial={testimonial} size="small" />
      <div className="min-w-0 flex-1">
        <h2 className="font-medium wrap-anywhere">{name}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {rating === null ? null : <RatingStars rating={rating} />}
          <span>{TESTIMONIAL_SOURCE_LABELS[source]}</span>
          {visible ? null : (
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <EyeOff aria-hidden className="size-4" />
              Escondido
            </span>
          )}
        </div>
        <p className="mt-2 line-clamp-3 max-w-prose wrap-anywhere">{text}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="h-11 bg-card">
            <Link
              to={`/depoimentos/${id}`}
              aria-label={`Editar o depoimento de ${name}`}
            >
              Editar
            </Link>
          </Button>
          <VisibilityButton testimonial={testimonial} />
        </div>
      </div>
    </li>
  );
}
