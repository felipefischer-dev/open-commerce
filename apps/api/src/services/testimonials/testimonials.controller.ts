import { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { Controller, DELETE, GET, POST, PUT } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { readPhotoUpload } from "../../internal/read-upload.js";
import { requireRole } from "../../internal/require-role.js";
import {
  saveTestimonialSchema,
  testimonialParamsSchema,
  testimonialSettingsSchema,
  testimonialVisibilitySchema,
} from "./testimonials.schema.js";
import { TestimonialsService } from "./testimonials.service.js";

const adminOnly = { onRequest: [authenticate, requireRole(UserRole.ADMIN)] };

@Controller({ route: "/testimonials" })
export default class TestimonialsController {
  @GET({ url: "/", options: adminOnly })
  async list() {
    return TestimonialsService.list();
  }

  /** Liga ou desliga a seção inteira na loja. */
  @PUT({ url: "/settings", options: adminOnly })
  async saveSettings(request: FastifyRequest) {
    const input = testimonialSettingsSchema.parse(request.body);
    return TestimonialsService.saveSettings(input);
  }

  @POST({ url: "/", options: adminOnly })
  async create(request: FastifyRequest) {
    const input = saveTestimonialSchema.parse(request.body);
    return TestimonialsService.create(input);
  }

  @PUT({ url: "/:id", options: adminOnly })
  async update(request: FastifyRequest) {
    const { id } = testimonialParamsSchema.parse(request.params);
    const input = saveTestimonialSchema.parse(request.body);
    return TestimonialsService.update(id, input);
  }

  @PUT({ url: "/:id/visibility", options: adminOnly })
  async setVisibility(request: FastifyRequest) {
    const { id } = testimonialParamsSchema.parse(request.params);
    const input = testimonialVisibilitySchema.parse(request.body);
    return TestimonialsService.setVisibility(id, input);
  }

  @DELETE({ url: "/:id", options: adminOnly })
  async remove(request: FastifyRequest) {
    const { id } = testimonialParamsSchema.parse(request.params);
    await TestimonialsService.remove(id);
    return { ok: true };
  }

  /** Envia a foto ou troca a atual. */
  @POST({ url: "/:id/photo", options: adminOnly })
  async savePhoto(request: FastifyRequest) {
    const { id } = testimonialParamsSchema.parse(request.params);
    return TestimonialsService.savePhoto(id, () => readPhotoUpload(request));
  }

  @DELETE({ url: "/:id/photo", options: adminOnly })
  async removePhoto(request: FastifyRequest) {
    const { id } = testimonialParamsSchema.parse(request.params);
    return TestimonialsService.removePhoto(id);
  }
}
