import { StoreImageSlot } from "@open-commerce/shared";
import { assertStorageEnabled } from "../../infra/storage.js";
import { discardPhoto, storePhoto } from "../../internal/photo-storage.js";
import { STORE_KEY, StoreModel } from "../../models/store.model.js";
import { httpError, retryOnDuplicateKey } from "../../utils/errors.js";
import { type StoreDto, StoreService } from "./store.service.js";

const SLOT_FIELDS = {
  [StoreImageSlot.LOGO]: "logo",
  [StoreImageSlot.COVER]: "cover",
  [StoreImageSlot.ABOUT]: "aboutPhoto",
} as const satisfies Record<StoreImageSlot, string>;

/** `readPhoto` só roda com o armazenamento configurado. */
export async function add(
  slot: StoreImageSlot,
  readPhoto: () => Promise<Buffer>,
): Promise<StoreDto> {
  assertStorageEnabled();
  const field = SLOT_FIELDS[slot];
  const photo = await storePhoto(await readPhoto());

  async function save() {
    // Sem o índice único, duas primeiras fotos criariam duas lojas.
    await StoreModel.init();
    return retryOnDuplicateKey("key", () =>
      StoreModel.findOneAndUpdate(
        { key: STORE_KEY },
        { $set: { [field]: photo } },
        { upsert: true, returnDocument: "before", setDefaultsOnInsert: true },
      )
        .lean()
        .exec(),
    );
  }

  const before = await save().catch(async (error: unknown) => {
    await discardPhoto(photo.fileId);
    throw error;
  });

  const replaced = before?.[field];
  if (replaced) await discardPhoto(replaced.fileId);
  return StoreService.read();
}

export async function remove(slot: StoreImageSlot): Promise<StoreDto> {
  const field = SLOT_FIELDS[slot];
  const before = await StoreModel.findOneAndUpdate(
    { key: STORE_KEY, [field]: { $ne: null } },
    { $set: { [field]: null } },
    { returnDocument: "before" },
  ).lean();
  const removed = before?.[field];
  if (!removed) throw httpError(404, "Foto não encontrada");

  await discardPhoto(removed.fileId);
  return StoreService.read();
}

export * as StoreImagesService from "./store-images.service.js";
