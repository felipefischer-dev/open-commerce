import type { FastifyRequest } from "fastify";
import { Controller, GET, POST } from "fastify-decorators";
import { authenticate } from "../../internal/authenticate.js";
import { changePasswordSchema, loginSchema } from "./auth.schema.js";
import { AuthService } from "./auth.service.js";

const authOnly = { onRequest: authenticate };

@Controller({ route: "/auth" })
export default class AuthController {
  @POST({ url: "/login" })
  async login(request: FastifyRequest) {
    const input = loginSchema.parse(request.body);
    return AuthService.login(input, request.ip);
  }

  /** Usuário da sessão. O id vem do token. */
  @GET({ url: "/me", options: authOnly })
  async me(request: FastifyRequest) {
    return AuthService.me(request.user.sub);
  }

  @POST({ url: "/password", options: authOnly })
  async changePassword(request: FastifyRequest) {
    const input = changePasswordSchema.parse(request.body);
    await AuthService.changePassword(request.user.sub, input);
    return { ok: true };
  }
}
