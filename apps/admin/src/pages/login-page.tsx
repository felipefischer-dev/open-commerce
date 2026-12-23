import { useLocation, useNavigate } from "react-router";
import { LoginForm } from "@/components/login-form";
import { returnPath } from "@/lib/return-path";

function passwordWasChanged(state: unknown): boolean {
  return (
    typeof state === "object" && state !== null && "passwordChanged" in state
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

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
        <LoginForm
          onSuccess={() =>
            navigate(returnPath(location.state), { replace: true })
          }
        />
      </div>
    </main>
  );
}
