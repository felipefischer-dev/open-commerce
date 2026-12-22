export interface MediaVariants {
  large: string;
  thumb: string;
}

export const MEDIA_CONTENT_TYPE = "image/webp";

const MEDIA_FILE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-sm)?\.webp$/;

function mediaFiles(fileId: string): MediaVariants {
  return { large: `${fileId}.webp`, thumb: `${fileId}-sm.webp` };
}

export function isMediaFile(file: string): boolean {
  return MEDIA_FILE.test(file);
}

/** Chave no bucket de um arquivo servido em `/media`. */
export function mediaKey(file: string): string {
  return `products/${file}`;
}

export function mediaKeys(fileId: string): MediaVariants {
  const { large, thumb } = mediaFiles(fileId);
  return { large: mediaKey(large), thumb: mediaKey(thumb) };
}

/** Caminhos sem host: cada tela acrescenta o endereço da API. */
export function mediaUrls(fileId: string): MediaVariants {
  const { large, thumb } = mediaFiles(fileId);
  return { large: `/media/${large}`, thumb: `/media/${thumb}` };
}
