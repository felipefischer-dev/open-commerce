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

/** A foto já não existe no servidor. */
export function withoutPhoto(current: Store, slot: StoreImageSlot): Store {
  return { ...current, [PHOTO_FIELD[slot]]: null };
}

/**
 * Leitura pedida em "Recarregar dados". O que mudou na tela desde que ela saiu
 * é mais novo: uma foto enviada ou removida, ou um salvamento.
 */
export function mergeReload(
  before: Store | undefined,
  current: Store | undefined,
  read: Store,
): Store {
  if (!current || current === before) return read;
  if (current.revision > read.revision) return current;
  const merged = { ...read };
  for (const field of Object.values(PHOTO_FIELD)) {
    if (current[field] !== before?.[field]) merged[field] = current[field];
  }
  return merged;
}

/** O que aparece embaixo da foto. O pedido de conferir some sem descrição. */
export function photoMessage(
  photo: { busy: boolean; status: string; unchecked: boolean },
  description: string,
): string {
  return photo.unchecked && !photo.busy && description.trim() !== ""
    ? "Foto trocada. Confira a descrição e salve."
    : photo.status;
}
