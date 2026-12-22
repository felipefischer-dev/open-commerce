/**
 * Limites do cadastro que a API ainda não publica em `@open-commerce/shared`.
 * Espelham `apps/api/src/services/products/products.schema.ts`.
 */
export const NAME_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 5000;
export const OPTION_NAME_MAX_LENGTH = 30;
export const OPTION_VALUE_MAX_LENGTH = 40;
export const IMAGE_ALT_MAX_LENGTH = 160;
export const PACKAGE_MAX_WEIGHT_GRAMS = 30_000;
export const PACKAGE_MAX_SIDE_CM = 200;
