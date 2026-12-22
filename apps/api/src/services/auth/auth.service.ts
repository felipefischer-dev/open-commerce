import type { UserRole } from "@open-commerce/shared";
import { hash, verify } from "argon2";
import { reserveLoginAttempt } from "../../internal/login-throttle.js";
import { signAccessToken } from "../../internal/tokens.js";
import { UserModel } from "../../models/user.model.js";
import { httpError } from "../../utils/errors.js";
import type { ChangePasswordInput, LoginInput } from "./auth.schema.js";

export interface UserDto {
  id: string;
  name: string;
  login: string;
  role: UserRole;
}

export interface AuthSessionDto {
  token: string;
  user: UserDto;
}

type UserLean = {
  _id: unknown;
  name: string;
  login: string;
  role: UserRole;
};

function toUser(row: UserLean): UserDto {
  return {
    id: String(row._id),
    name: row.name,
    login: row.login,
    role: row.role,
  };
}

/** Conferido quando a conta não existe, para o tempo de resposta não revelar isso. */
const absentUserHash = hash("conta-inexistente");

export async function login(
  input: LoginInput,
  ip: string,
): Promise<AuthSessionDto> {
  const releaseAttempt = reserveLoginAttempt(input.login, ip);
  const user = await UserModel.findOne({ login: input.login }).lean();
  const passwordMatches = await verify(
    user?.passwordHash ?? (await absentUserHash),
    input.password,
  );
  if (!user || !passwordMatches)
    throw httpError(401, "Login ou senha inválidos");

  releaseAttempt();
  return {
    token: signAccessToken({ sub: String(user._id), role: user.role }),
    user: toUser(user),
  };
}

export async function me(userId: string): Promise<UserDto> {
  const user = await UserModel.findById(userId).lean();
  if (!user) throw httpError(404, "Usuário não encontrado");
  return toUser(user);
}

/** Encerra todas as sessões, inclusive a de quem trocou a senha. */
export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<void> {
  const user = await UserModel.findById(userId);
  if (!user) throw httpError(404, "Usuário não encontrado");

  const passwordMatches = await verify(
    user.passwordHash,
    input.currentPassword,
  );
  if (!passwordMatches) throw httpError(400, "Senha atual incorreta");

  user.passwordHash = await hash(input.newPassword);
  user.passwordChangedAt = new Date();
  await user.save();
}

export * as AuthService from "./auth.service.js";
