import { Photo } from "@/components/photo";
import type { CatalogImage } from "@/lib/types";

/** No celular, uma tira que corre para o lado; no computador, todas à vista. */
export function Gallery({ images }: { images: CatalogImage[] }) {
  const [cover = null] = images;
  if (images.length < 2) {
    return (
      <Photo
        image={cover}
        eager
        sizes="(min-width: 64rem) 36rem, 100vw"
        className="aspect-square w-full rounded-lg"
      />
    );
  }
  return (
    <ul
      aria-label="Fotos do produto"
      className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:p-0"
    >
      {images.map((image, index) => (
        <li
          key={image.url}
          className="w-[86%] shrink-0 snap-start sm:w-[60%] lg:w-auto lg:first:col-span-2"
        >
          <Photo
            image={image}
            eager={index === 0}
            sizes="(min-width: 64rem) 36rem, 86vw"
            className="aspect-square w-full rounded-lg"
          />
        </li>
      ))}
    </ul>
  );
}
