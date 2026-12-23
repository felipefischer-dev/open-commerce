import { photoFit } from "@open-commerce/shared";
import { type PhotoSlots, photoSizes } from "@/lib/layout";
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
  slots,
  fill = false,
  eager = false,
  className,
}: {
  image: StoreImage;
  alt: string;
  /** Decidem o corte e o arquivo que o navegador baixa. */
  slots: PhotoSlots;
  /** Corta mesmo que sobre pouco: foto de ambiente, não de produto. */
  fill?: boolean;
  eager?: boolean;
  className?: string;
}) {
  const { phone, desktop } = slots;
  const cover = fill || photoFit(image, phone.ratio, desktop.ratio) === "cover";
  const photo = (
    <img
      src={image.url}
      srcSet={`${image.thumbUrl} ${thumbWidth(image)}w, ${image.url} ${image.width}w`}
      sizes={photoSizes(image, slots)}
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
