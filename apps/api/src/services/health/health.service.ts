import mongoose from "mongoose";
import { httpError } from "../../utils/errors.js";

export async function check(): Promise<{ ok: true }> {
  if (mongoose.connection.readyState !== 1) {
    throw httpError(503, "Banco indisponível");
  }

  return { ok: true };
}

export * as HealthService from "./health.service.js";
