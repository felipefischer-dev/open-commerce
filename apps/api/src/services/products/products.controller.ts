import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, DELETE, GET, POST, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { readPhotoUpload } from "../../internal/read-upload.js";
import { requireRole } from "../../internal/require-role.js";
import { ProductImagesService } from "./product-images.service.js";
import {
  arrangeImagesSchema,
  productImageParamsSchema,
  productParamsSchema,
  saveProductSchema,
  updateProductSchema,
} from "./products.schema.js";
import { ProductsService } from "./products.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/products" })
export default class ProductsController {
  @GET({ url: "/", options: adminOnly })
  async list() {
    return ProductsService.list();
  }

  @POST({ url: "/", options: adminOnly })
  async create(request: FastifyRequest) {
    const input = saveProductSchema.parse(request.body);
    return ProductsService.create(input);
  }

  @GET({ url: "/:id", options: adminOnly })
  async read(request: FastifyRequest) {
    const { id } = productParamsSchema.parse(request.params);
    return ProductsService.read(id);
  }

  @PUT({ url: "/:id", options: adminOnly })
  async update(request: FastifyRequest) {
    const { id } = productParamsSchema.parse(request.params);
    const input = updateProductSchema.parse(request.body);
    return ProductsService.update(id, input);
  }

  @DELETE({ url: "/:id", options: adminOnly })
  async remove(request: FastifyRequest) {
    const { id } = productParamsSchema.parse(request.params);
    await ProductsService.remove(id);
    return { ok: true };
  }

  @POST({ url: "/:id/images", options: adminOnly })
  async addImage(request: FastifyRequest) {
    const { id } = productParamsSchema.parse(request.params);
    return ProductImagesService.add(id, () => readPhotoUpload(request));
  }

  /** Nova ordem e textos alternativos. */
  @PUT({ url: "/:id/images", options: adminOnly })
  async arrangeImages(request: FastifyRequest) {
    const { id } = productParamsSchema.parse(request.params);
    const input = arrangeImagesSchema.parse(request.body);
    return ProductImagesService.arrange(id, input);
  }

  @DELETE({ url: "/:id/images/:imageId", options: adminOnly })
  async removeImage(request: FastifyRequest) {
    const { id, imageId } = productImageParamsSchema.parse(request.params);
    return ProductImagesService.remove(id, imageId);
  }
}
