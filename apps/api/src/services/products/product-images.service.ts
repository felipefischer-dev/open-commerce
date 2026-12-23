import { PRODUCT_MAX_IMAGES } from "@open-commerce/shared";
import { Types } from "mongoose";
import { assertStorageEnabled } from "../../infra/storage.js";
import { discardPhoto, storePhoto } from "../../internal/photo-storage.js";
import { ProductModel } from "../../models/product.model.js";
import { httpError } from "../../utils/errors.js";
import type { ArrangeImagesInput } from "./products.schema.js";
import {
  type ProductDto,
  ProductsService,
  productNotFound,
  toProduct,
} from "./products.service.js";

function tooManyImages() {
  return httpError(
    409,
    `Cada produto pode ter até ${PRODUCT_MAX_IMAGES} fotos`,
  );
}

/** `readPhoto` só roda depois das conferências que não dependem do arquivo. */
export async function add(
  productId: string,
  readPhoto: () => Promise<Buffer>,
): Promise<ProductDto> {
  const product = await ProductModel.findById(productId)
    .select("name images")
    .lean();
  if (!product) throw productNotFound();
  assertStorageEnabled();
  if (product.images.length >= PRODUCT_MAX_IMAGES) throw tooManyImages();

  const photo = await storePhoto(await readPhoto());

  try {
    const updated = await ProductModel.findOneAndUpdate(
      // Sem a última posição ocupada, ainda cabe uma foto.
      {
        _id: productId,
        [`images.${PRODUCT_MAX_IMAGES - 1}`]: { $exists: false },
      },
      {
        $push: {
          images: {
            _id: new Types.ObjectId(),
            ...photo,
            alt: product.name,
          },
        },
      },
      { returnDocument: "after" },
    ).lean();
    if (updated) return toProduct(updated);
    throw (await ProductModel.exists({ _id: productId }))
      ? tooManyImages()
      : productNotFound();
  } catch (error) {
    await discardPhoto(photo.fileId);
    throw error;
  }
}

function changedImages() {
  return httpError(
    409,
    "As fotos deste produto mudaram depois que você abriu a página. Recarregue para ver as atuais.",
  );
}

export async function arrange(
  productId: string,
  input: ArrangeImagesInput,
): Promise<ProductDto> {
  const product = await ProductModel.findById(productId)
    .select("images")
    .lean();
  if (!product) throw productNotFound();

  const current = new Map(
    product.images.map((image) => [String(image._id), image]),
  );
  const images = input.images.flatMap(({ id, alt }) => {
    const image = current.get(id);
    // Cada foto vale uma vez: a repetida deixa a lista menor que o pedido.
    current.delete(id);
    return image ? [{ ...image, alt }] : [];
  });
  if (current.size > 0 || images.length !== input.images.length) {
    throw changedImages();
  }
  if (images.length === 0) return ProductsService.read(productId);

  const updated = await ProductModel.findOneAndUpdate(
    {
      _id: productId,
      images: { $size: images.length },
      $and: images.map((image) => ({ "images._id": image._id })),
    },
    { $set: { images } },
    { returnDocument: "after" },
  ).lean();
  if (updated) return toProduct(updated);

  throw (await ProductModel.exists({ _id: productId }))
    ? changedImages()
    : productNotFound();
}

export async function remove(
  productId: string,
  imageId: string,
): Promise<ProductDto> {
  const product = await ProductModel.findOne({
    _id: productId,
    "images._id": imageId,
  })
    .select("images")
    .lean();
  const image = product?.images.find((item) => String(item._id) === imageId);

  const updated =
    image &&
    (await ProductModel.findOneAndUpdate(
      { _id: productId, "images._id": imageId },
      { $pull: { images: { _id: image._id } } },
      { returnDocument: "after" },
    ).lean());
  if (!updated) throw httpError(404, "Foto não encontrada");

  await discardPhoto(image.fileId);
  return toProduct(updated);
}

export * as ProductImagesService from "./product-images.service.js";
