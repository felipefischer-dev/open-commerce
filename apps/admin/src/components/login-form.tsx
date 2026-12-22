import type { FormEvent, ReactNode } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import { useLogin } from "@/queries/auth.queries";

export function LoginForm({
  defaultLogin,
  onSuccess,
  children,
}: {
  defaultLogin?: string;
  onSuccess?: () => void;
  /** Outra saída, embaixo do botão Entrar. */
  children?: ReactNode;
}) {
  const login = useLogin();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (login.isPending) return;
    const data = new FormData(event.currentTarget);
    login.mutate(
      {
        login: String(data.get("login")),
        password: String(data.get("password")),
      },
      { onSuccess },
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5">
      <FormField
        label="Login"
        name="login"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={defaultLogin}
        required
      />
      <FormField
        label="Senha"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {login.error ? (
        <p role="alert" className="text-destructive">
          {messageFrom(login.error)}
        </p>
      ) : null}
      <div className="space-y-3">
        <Button
          type="submit"
          className="h-11 w-full"
          disabled={login.isPending}
        >
          {login.isPending ? "Entrando…" : "Entrar"}
        </Button>
        {children}
      </div>
    </form>
  );
}
