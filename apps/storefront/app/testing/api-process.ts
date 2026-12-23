import type { startShop, TestApi } from "./api-types";

/**
 * API de verdade, com banco em memória. Roda em outro processo, dentro de
 * `apps/api`: os decorators dela precisam do tsconfig de lá. O endereço e um
 * produto saem por mensagem; quando o teste desliga o canal, tudo fecha.
 */
const path = new URL("../../../api/src/testing/shop.ts", import.meta.url);
const module: { startShop: typeof startShop } = await import(path.href);
const shop = await module.startShop();
await shop.reset();
const ready: TestApi = {
  product: await shop.createProduct(),
  url: await shop.app.listen({ port: 0, host: "127.0.0.1" }),
};
process.send?.(ready);
process.once("disconnect", async () => {
  await shop.stop();
  process.exit(0);
});
