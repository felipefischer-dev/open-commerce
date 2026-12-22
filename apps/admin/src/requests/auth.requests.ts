import { apiFetch } from "@/lib/api";
import type { AuthSession, User } from "@/lib/types";

export interface LoginPayload {
  login: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export async function login(payload: LoginPayload): Promise<AuthSession> {
  return apiFetch<AuthSession>("/auth/login", {
    method: "POST",
    body: payload,
    anonymous: true,
  });
}

export async function me(): Promise<User> {
  return apiFetch<User>("/auth/me");
}

export async function changePassword(
  payload: ChangePasswordPayload,
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>("/auth/password", {
    method: "POST",
    body: payload,
  });
}

export * as AuthRequests from "./auth.requests";
