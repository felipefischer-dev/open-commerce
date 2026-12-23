import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, DELETE, GET, POST, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { readPhotoUpload } from "../../internal/read-upload.js";
import { requireRole } from "../../internal/require-role.js";
import { saveStoreSchema, storeImageParamsSchema } from "./store.schema.js";
import { StoreService } from "./store.service.js";
import { StoreImagesService } from "./store-images.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/store" })
export default class StoreController {
  /** Público: nome, aparência e contato aparecem em todas as páginas da loja. */
  @GET({ url: "/" })
  async read() {
    return StoreService.read();
  }

  @PUT({ url: "/", options: adminOnly })
  async save(request: FastifyRequest) {
    const input = saveStoreSchema.parse(request.body);
    return StoreService.save(input);
  }

  /** Troca a foto que houver no lugar. */
  @POST({ url: "/images/:slot", options: adminOnly })
  async addImage(request: FastifyRequest) {
    const { slot } = storeImageParamsSchema.parse(request.params);
    return StoreImagesService.add(slot, () => readPhotoUpload(request));
  }

  @DELETE({ url: "/images/:slot", options: adminOnly })
  async removeImage(request: FastifyRequest) {
    const { slot } = storeImageParamsSchema.parse(request.params);
    return StoreImagesService.remove(slot);
  }
}
