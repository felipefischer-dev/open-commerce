import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@open-commerce/shared";
import { z } from "zod";

export const loginSchema = z.object({
  login: z
    .string("Informe o login")
    .trim()
    .min(1, "Informe o login")
    .max(40)
    .regex(/^[a-z0-9._-]+$/i, "Use letras, números, ponto, _ ou -")
    .transform((value) => value.toLowerCase()),
  password: z
    .string("Informe a senha")
    .min(1, "Informe a senha")
    .max(PASSWORD_MAX_LENGTH),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z
    .string("Informe a senha atual")
    .min(1, "Informe a senha atual")
    .max(PASSWORD_MAX_LENGTH),
  newPassword: z
    .string("Informe a senha nova")
    .min(
      PASSWORD_MIN_LENGTH,
      `A senha nova precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres`,
    )
    .max(PASSWORD_MAX_LENGTH),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
