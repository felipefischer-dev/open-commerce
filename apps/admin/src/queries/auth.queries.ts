import { createMutation, createQuery } from "react-query-kit";
import { setToken } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import type { AuthSession, User } from "@/lib/types";
import {
  AuthRequests,
  type ChangePasswordPayload,
  type LoginPayload,
} from "@/requests/auth.requests";

export function endSession(): void {
  setToken(null);
  queryClient.clear();
}

export const useMe = createQuery<User>({
  queryKey: ["auth", "me"],
  fetcher: () => AuthRequests.me(),
});

export const useLogin = createMutation({
  mutationFn: (payload: LoginPayload) => AuthRequests.login(payload),
  onSuccess: (session: AuthSession) => {
    setToken(session.token);
    queryClient.setQueryData(["auth", "me"], session.user);
  },
});

export const useChangePassword = createMutation({
  mutationFn: (payload: ChangePasswordPayload) =>
    AuthRequests.changePassword(payload),
});
