import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import { setToken } from "@/lib/session";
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
    // As leituras que a sessão vencida derrubou, com o painel ainda aberto.
    queryClient.refetchQueries({
      predicate: (query) => query.state.status === "error",
    });
  },
});

export const useChangePassword = createMutation({
  mutationFn: (payload: ChangePasswordPayload) =>
    AuthRequests.changePassword(payload),
});
