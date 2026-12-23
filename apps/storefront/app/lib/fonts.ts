import hanken from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url";
import literata from "@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2?url";
import sofia from "@fontsource-variable/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-wght-normal.woff2?url";
import { StoreTheme } from "@open-commerce/shared";

/** Letra do título, a que mais muda a página se chegar tarde. */
export const DISPLAY_FONT_FILES: Record<StoreTheme, string> = {
  [StoreTheme.SHOWCASE]: hanken,
  [StoreTheme.WORKBENCH]: literata,
  [StoreTheme.LABEL]: sofia,
};
