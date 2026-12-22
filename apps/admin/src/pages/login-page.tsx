import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import { useLogin } from "@/queries/auth.queries";

function passwordWasChanged(state: unknown): boolean {
  return (
    typeof state === "object" && state !== null && "passwordChanged" in state
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useLogin();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    login.mutate(
      {
        login: String(data.get("login")),
        password: String(data.get("password")),
      },
      { onSuccess: () => navigate("/", { replace: true }) },
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">Entrar no painel</h1>
        <p className="mt-2 text-muted-foreground">
          Acesso de quem administra a loja.
        </p>
        {passwordWasChanged(location.state) ? (
          <p role="status" className="mt-4 text-success">
            Senha alterada. Entre com a senha nova.
          </p>
        ) : null}
        <form onSubmit={submit} className="mt-6 space-y-5">
          <FormField
            label="Login"
            name="login"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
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
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={login.isPending}
          >
            {login.isPending ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </div>
    </main>
  );
}
