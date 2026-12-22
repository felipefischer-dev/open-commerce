import type { UserRole } from "@open-commerce/shared";
import type { FastifyRequest } from "fastify";
import { httpError } from "../utils/errors.js";

/** Roda depois de `authenticate`, que preenche `request.user`. */
export function requireRole(role: UserRole) {
  return async function requireRoleHook(
    request: FastifyRequest,
  ): Promise<void> {
    if (request.user.role !== role) {
      throw httpError(403, "Você não tem permissão para esta ação");
    }
  };
}
