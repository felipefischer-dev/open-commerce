import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { UserRole } from "@open-commerce/shared";
import { hash } from "argon2";
import mongoose from "mongoose";
import { connectDatabase } from "./infra/database.js";
import { env } from "./infra/env.js";
import { UserModel } from "./models/user.model.js";

await connectDatabase(env.MONGODB_URI);

if (await UserModel.exists({})) {
  console.log("Já existe uma conta. O seed não altera senhas.");
} else {
  const password = randomBytes(12).toString("base64url");
  await UserModel.create({
    name: "Administrador",
    login: "admin",
    passwordHash: await hash(password),
    role: UserRole.ADMIN,
  });
  console.log("Conta criada. Guarde a senha: ela não aparece de novo.");
  console.log(`Login: admin\nSenha: ${password}`);
}

await mongoose.disconnect();
