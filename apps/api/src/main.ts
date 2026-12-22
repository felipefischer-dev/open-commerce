import "reflect-metadata";
import { env } from "./infra/env.js";
import { buildServer } from "./infra/server.js";

const app = await buildServer();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    app
      .close()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  });
}

await app.listen({ port: env.PORT, host: "0.0.0.0" });
