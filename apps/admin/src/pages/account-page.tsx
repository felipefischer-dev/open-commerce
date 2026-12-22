import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@open-commerce/shared";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import { endSession, useChangePassword } from "@/queries/auth.queries";

export function AccountPage() {
  const navigate = useNavigate();
  const changePassword = useChangePassword();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    changePassword.mutate(
      {
        currentPassword: String(data.get("currentPassword")),
        newPassword: String(data.get("newPassword")),
      },
      {
        onSuccess: () => {
          navigate("/login", {
            replace: true,
            state: { passwordChanged: true },
          });
          endSession();
        },
      },
    );
  }

  return (
    <section className="max-w-sm">
      <h1 className="text-2xl font-semibold">Trocar senha</h1>
      <p className="mt-2 text-muted-foreground">
        Depois da troca, você entra de novo em todos os aparelhos.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <FormField
          label="Senha atual"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormField
          label="Senha nova"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
          required
        />
        {changePassword.error ? (
          <p role="alert" className="text-destructive">
            {messageFrom(changePassword.error)}
          </p>
        ) : null}
        <Button
          type="submit"
          className="h-11"
          disabled={changePassword.isPending}
        >
          {changePassword.isPending ? "Trocando…" : "Trocar senha"}
        </Button>
      </form>
    </section>
  );
}
