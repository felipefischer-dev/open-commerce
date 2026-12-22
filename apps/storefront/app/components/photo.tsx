import type { CatalogImage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Maior lado da miniatura que a API gera. */
const THUMB_SIDE = 480;

function thumbWidth({ width, height }: CatalogImage): number {
  const scale = Math.min(1, THUMB_SIDE / Math.max(width, height));
  return Math.round(width * scale);
}

/** Sem foto, o espaço continua lá e a grade não desalinha. */
export function Photo({
  image,
  sizes,
  eager = false,
  className,
}: {
  image: CatalogImage | null;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  if (!image) {
    return (
      <div
        className={cn(
          "grid place-items-center border bg-background text-sm text-muted-foreground",
          className,
        )}
      >
        Sem foto
      </div>
    );
  }
  return (
    <img
      src={image.url}
      srcSet={`${image.thumbUrl} ${thumbWidth(image)}w, ${image.url} ${image.width}w`}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={cn("bg-muted object-cover", className)}
    />
  );
}
