import { TESTIMONIAL_MAX_RATING } from "@open-commerce/shared";
import { Star } from "lucide-react";
import { RATINGS } from "@/lib/testimonial-form";
import { cn } from "@/lib/utils";

export function RatingStars({ rating }: { rating: number }) {
  return (
    <span
      role="img"
      aria-label={`Nota ${rating} de ${TESTIMONIAL_MAX_RATING}`}
      className="inline-flex gap-0.5"
    >
      {RATINGS.map((value) => (
        <Star
          key={value}
          aria-hidden
          className={cn("size-4", value <= rating && "fill-current")}
        />
      ))}
    </span>
  );
}
