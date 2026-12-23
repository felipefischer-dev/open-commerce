/** Situação do produto na loja. */
export enum ProductStatus {
  DRAFT = "draft",
  PUBLISHED = "published",
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  [ProductStatus.DRAFT]: "Rascunho",
  [ProductStatus.PUBLISHED]: "Publicado",
};

/** Como o produto é vendido. */
export enum ProductAvailability {
  IN_STOCK = "in_stock",
  MADE_TO_ORDER = "made_to_order",
}

export const PRODUCT_AVAILABILITY_LABELS: Record<ProductAvailability, string> =
  {
    [ProductAvailability.IN_STOCK]: "Pronta entrega",
    [ProductAvailability.MADE_TO_ORDER]: "Sob encomenda",
  };

export const PRODUCT_MAX_OPTIONS = 2;
export const PRODUCT_MAX_OPTION_VALUES = 20;
export const PRODUCT_MAX_VARIANTS = 100;
export const PRODUCT_MAX_IMAGES = 10;
export const PRODUCT_MAX_PRICE_CENTS = 10_000_000;
export const PRODUCT_MAX_STOCK = 100_000;
export const PRODUCT_MAX_PRODUCTION_DAYS = 90;
export const PRODUCT_SUMMARY_MAX_LENGTH = 80;
export const PRODUCT_MAX_SPECS = 12;
export const PRODUCT_SPEC_NAME_MAX_LENGTH = 40;
export const PRODUCT_SPEC_VALUE_MAX_LENGTH = 200;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
