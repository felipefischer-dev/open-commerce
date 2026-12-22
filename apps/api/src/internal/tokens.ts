import type { UserRole } from "@open-commerce/shared";
import { createSigner } from "fast-jwt";
import { env } from "../infra/env.js";

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

const sign = createSigner({
  key: env.JWT_SECRET,
  expiresIn: 60 * 60 * 24 * 7 * 1000,
});

export function signAccessToken(payload: AccessTokenPayload): string {
  return sign(payload);
}
