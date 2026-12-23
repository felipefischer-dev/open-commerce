import { photoFit } from "@/lib/layout";
import type { StoreImage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Maior lado da miniatura que a API gera. */
const THUMB_SIDE = 480;

function thumbWidth({ width, height }: StoreImage): number {
  const scale = Math.min(1, THUMB_SIDE / Math.max(width, height));
  return Math.round(width * scale);
}

/**
 * Preenche o espaço que o `className` define. Foto de formato muito diferente
 * aparece inteira, com margem, sobre uma bandeja: produto não se corta.
 */
export function Photo({
  image,
  alt,
  slotRatio,
  sizes,
  eager = false,
  className,
}: {
  image: StoreImage;
  alt: string;
  /** Largura dividida pela altura do espaço, para decidir o corte. */
  slotRatio: number;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  const cover = photoFit(image, slotRatio) === "cover";
  const photo = (
    <img
      src={image.url}
      srcSet={`${image.thumbUrl} ${thumbWidth(image)}w, ${image.url} ${image.width}w`}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={
        cover
          ? cn("block w-full bg-surface object-cover", className)
          : "absolute inset-[7%] size-[86%] object-contain"
      }
    />
  );
  if (cover) return photo;
  return (
    <div
      className={cn("relative w-full overflow-hidden bg-surface", className)}
    >
      {photo}
    </div>
  );
}
