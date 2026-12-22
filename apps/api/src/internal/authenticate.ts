import type { FastifyRequest } from "fastify";
import { UserModel } from "../models/user.model.js";
import { httpError } from "../utils/errors.js";

export async function authenticate(request: FastifyRequest): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    throw httpError(401, "Não autenticado");
  }

  const user = await UserModel.findById(request.user.sub)
    .select("passwordChangedAt")
    .lean();
  if (!user) throw httpError(401, "Não autenticado");

  const issuedAt = request.user.iat;
  if (
    user.passwordChangedAt &&
    typeof issuedAt === "number" &&
    user.passwordChangedAt.getTime() > issuedAt * 1000
  ) {
    throw httpError(401, "Não autenticado");
  }
}
