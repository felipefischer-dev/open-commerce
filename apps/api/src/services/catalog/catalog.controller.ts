import type { FastifyRequest } from "fastify";
import { Controller, GET } from "fastify-decorators";
import {
  catalogProductParamsSchema,
  listCatalogSchema,
} from "./catalog.schema.js";
import { CatalogService } from "./catalog.service.js";

/** Público: só o que a loja mostra de produtos publicados. */
@Controller({ route: "/catalog" })
export default class CatalogController {
  @GET({ url: "/products" })
  async list(request: FastifyRequest) {
    const { page } = listCatalogSchema.parse(request.query);
    return CatalogService.list(page);
  }

  @GET({ url: "/products/:slug" })
  async read(request: FastifyRequest) {
    const { slug } = catalogProductParamsSchema.parse(request.params);
    return CatalogService.read(slug);
  }
}
