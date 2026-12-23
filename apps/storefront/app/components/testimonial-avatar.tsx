import { initials } from "@/lib/initials";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHAPE =
  "shrink-0 showcase:size-18 showcase:self-end workbench:size-13 label:size-14 label:rounded-full";

/** Foto ou iniciais. O nome está ao lado, então não se repete. */
export function TestimonialAvatar({
  testimonial: { name, photo },
}: {
  testimonial: Testimonial;
}) {
  if (!photo) {
    return (
      <span
        aria-hidden
        className={cn(
          SHAPE,
          "grid place-items-center font-semibold showcase:bg-foreground/8 workbench:bg-surface label:bg-background",
        )}
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      src={photo.thumbUrl}
      alt=""
      width={72}
      height={72}
      loading="lazy"
      className={cn(SHAPE, "bg-surface object-cover")}
    />
  );
}
