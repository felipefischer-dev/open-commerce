import { Dialog } from "radix-ui";
import { useRef } from "react";
import { LoginForm } from "@/components/login-form";
import { Button } from "@/components/ui/button";
import { useSessionExpired } from "@/hooks/use-session-expired";

/** Entrar de novo por cima da tela atual, que continua montada como estava. */
export function SessionDialog({
  login,
  onSignOut,
}: {
  login: string;
  onSignOut: () => void;
}) {
  const expired = useSessionExpired();
  const opener = useRef<Element | null>(null);

  return (
    <Dialog.Root open={expired}>
      {/* Sai da página junto com a sessão vencida, para o foco poder voltar. */}
      {expired ? (
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/50" />
          <Dialog.Content
            onEscapeKeyDown={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              opener.current = document.activeElement;
              const content = event.currentTarget;
              if (!(content instanceof HTMLElement)) return;
              const password = content.querySelector<HTMLInputElement>(
                'input[name="password"]',
              );
              if (!password) return;
              event.preventDefault();
              password.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const lost = document.activeElement === document.body;
              if (lost && opener.current instanceof HTMLElement) {
                opener.current.focus();
              }
            }}
            className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-card p-5 shadow-lg outline-none sm:p-6"
          >
            <Dialog.Title className="text-lg font-semibold">
              Sua sessão terminou
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-muted-foreground">
              Entre de novo para continuar de onde parou. O que você digitou não
              se perdeu.
            </Dialog.Description>
            <LoginForm defaultLogin={login}>
              <Button
                variant="ghost"
                className="h-11 w-full"
                onClick={onSignOut}
              >
                Sair
              </Button>
            </LoginForm>
          </Dialog.Content>
        </Dialog.Portal>
      ) : null}
    </Dialog.Root>
  );
}
