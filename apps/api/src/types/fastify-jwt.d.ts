import type { UserRole } from "@open-commerce/shared";
import "@fastify/jwt";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; role: UserRole; iat?: number };
    user: { sub: string; role: UserRole; iat?: number };
  }
}
