import type { FastifyReply, FastifyRequest } from "fastify";
import { Controller, GET } from "fastify-decorators";
import { MEDIA_CONTENT_TYPE } from "../../utils/media.js";
import { mediaParamsSchema } from "./media.schema.js";
import { MediaService } from "./media.service.js";

@Controller({ route: "/media" })
export default class MediaController {
  /** Público: a loja mostra as fotos sem login. */
  @GET({ url: "/:file" })
  async read(request: FastifyRequest, reply: FastifyReply) {
    const { file } = mediaParamsSchema.parse(request.params);
    const content = await MediaService.read(file);
    // Só depois da leitura, para um erro não ganhar o cache longo.
    return reply
      .type(MEDIA_CONTENT_TYPE)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .header("X-Content-Type-Options", "nosniff")
      .send(content);
  }
}
