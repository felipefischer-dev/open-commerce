import { mediaUrl } from "@/lib/api";
import { initials } from "@/lib/initials";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Foto ou iniciais. O nome sempre aparece por perto, então não se repete. */
export function TestimonialAvatar({
  testimonial: { name, photo },
  size,
}: {
  testimonial: Pick<Testimonial, "name" | "photo">;
  size: "small" | "large";
}) {
  const className = cn(
    "shrink-0 rounded-full border bg-muted",
    size === "small" ? "size-12" : "size-24 text-2xl",
  );
  if (!photo) {
    return (
      <span
        aria-hidden
        className={cn(className, "grid place-items-center font-medium")}
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      src={mediaUrl(photo.thumbUrl)}
      alt=""
      width={photo.width}
      height={photo.height}
      loading="lazy"
      className={cn(className, "object-cover")}
    />
  );
}
