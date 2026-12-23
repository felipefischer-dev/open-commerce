import { TESTIMONIAL_MAX_RATING } from "@open-commerce/shared";

const VALUES = Array.from(
  { length: TESTIMONIAL_MAX_RATING },
  (_, index) => index + 1,
);

/** Cheia ou só o contorno: a diferença não depende da cor. */
export function RatingStars({ rating }: { rating: number }) {
  return (
    <span
      role="img"
      aria-label={`Nota ${rating} de ${TESTIMONIAL_MAX_RATING}`}
      className="flex gap-0.5"
    >
      {VALUES.map((value) => (
        <svg
          key={value}
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill={value <= rating ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
          className="size-4"
        >
          <path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.4 6.4-.9z" />
        </svg>
      ))}
    </span>
  );
}
