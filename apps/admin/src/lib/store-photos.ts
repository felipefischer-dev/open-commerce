import { StoreImageSlot } from "@open-commerce/shared";
import type { Store } from "@/lib/types";

/** Campo da loja que guarda a foto de cada lugar. */
export const PHOTO_FIELD = {
  [StoreImageSlot.LOGO]: "logo",
  [StoreImageSlot.COVER]: "cover",
  [StoreImageSlot.ABOUT]: "aboutPhoto",
} as const satisfies Record<StoreImageSlot, keyof Store>;

/**
 * Da resposta de uma foto só entra a foto daquele lugar. As outras podem ser de
 * antes de um envio que terminou no meio, e a `revision` nova esconderia de quem
 * está editando uma mudança feita em outra aba.
 */
export function mergePhoto(
  current: Store | undefined,
  response: Store,
  slot: StoreImageSlot,
): Store {
  if (!current) return response;
  const field = PHOTO_FIELD[slot];
  return { ...current, [field]: response[field] };
}

/**
 * Um envio de foto pode terminar no meio do salvamento. A resposta não diz qual
 * foto é mais nova, e salvar os dados nunca muda as fotos: valem as da tela.
 */
export function mergeSaved(current: Store | undefined, saved: Store): Store {
  if (!current) return saved;
  const { logo, cover, aboutPhoto } = current;
  return { ...saved, logo, cover, aboutPhoto };
}
