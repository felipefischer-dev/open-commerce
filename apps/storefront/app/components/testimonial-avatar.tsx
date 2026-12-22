import { initials } from "@/lib/initials";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

const SHAPE = "size-11 shrink-0 rounded-full bg-muted";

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
        className={cn(SHAPE, "grid place-items-center text-sm font-medium")}
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      src={photo.thumbUrl}
      alt=""
      width={44}
      height={44}
      loading="lazy"
      className={cn(SHAPE, "object-cover")}
    />
  );
}
