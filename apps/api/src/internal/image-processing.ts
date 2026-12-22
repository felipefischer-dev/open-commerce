import sharp from "sharp";
import { httpError } from "../utils/errors.js";

const MAX_INPUT_PIXELS = 50_000_000;
const LARGE_SIZE_PX = 1600;
const THUMB_SIZE_PX = 480;
const WEBP_QUALITY = 82;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

export interface ProcessedImage {
  large: Buffer;
  thumb: Buffer;
  /** Medidas da versão grande, já com a orientação aplicada. */
  width: number;
  height: number;
}

function invalidImage() {
  return httpError(400, "Envie uma foto JPG, PNG ou WebP");
}

/** O formato vem do conteúdo; extensão e tipo declarado não contam. */
async function assertAcceptedImage(input: Buffer): Promise<void> {
  // Lê só o cabeçalho, então o limite de pixels pode esperar a mensagem própria.
  const metadata = await sharp(input, { limitInputPixels: false })
    .metadata()
    .catch(() => {
      throw invalidImage();
    });
  if (!ACCEPTED_FORMATS.has(metadata.format)) throw invalidImage();
  if (metadata.width * metadata.height > MAX_INPUT_PIXELS) {
    throw httpError(
      400,
      "A foto tem pixels demais. Envie uma de até 50 megapixels",
    );
  }
}

/** O sharp descarta EXIF, GPS e os demais metadados por padrão. */
function render(input: Buffer, size: number) {
  // "error" recusa arquivo truncado, mas tolera avisos comuns em fotos de celular.
  return sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
    .autoOrient()
    .resize({
      width: size,
      height: size,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  await assertAcceptedImage(input);
  try {
    const large = await render(input, LARGE_SIZE_PX);
    const thumb = await render(input, THUMB_SIZE_PX);
    return {
      large: large.data,
      thumb: thumb.data,
      width: large.info.width,
      height: large.info.height,
    };
  } catch {
    throw invalidImage();
  }
}
