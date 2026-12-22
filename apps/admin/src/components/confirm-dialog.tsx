import { AlertDialog } from "radix-ui";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";

export interface Confirmation {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

/** Aberto enquanto houver `confirmation`. O foco volta para quem abriu. */
export function ConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: Confirmation | null;
  /** `confirmed` separa quem confirmou de quem desistiu. */
  onClose: (confirmed: boolean) => void;
}) {
  const opener = useRef<Element | null>(null);
  const confirmed = useRef(false);

  return (
    <AlertDialog.Root
      open={confirmation !== null}
      onOpenChange={(open) => {
        if (open) return;
        onClose(confirmed.current);
        confirmed.current = false;
      }}
    >
      {confirmation ? (
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-foreground/50" />
          <AlertDialog.Content
            onOpenAutoFocus={() => {
              opener.current = document.activeElement;
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const element = opener.current;
              const lost = document.activeElement === document.body;
              if (lost && element instanceof HTMLElement) element.focus();
            }}
            className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-card p-5 shadow-lg outline-none sm:p-6"
          >
            <AlertDialog.Title className="text-lg font-semibold wrap-anywhere">
              {confirmation.title}
            </AlertDialog.Title>
            <AlertDialog.Description asChild>
              <div className="mt-2 space-y-2 text-muted-foreground wrap-anywhere">
                {confirmation.description}
              </div>
            </AlertDialog.Description>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <AlertDialog.Cancel asChild>
                <Button variant="outline" className="h-11">
                  {confirmation.cancelLabel ?? "Cancelar"}
                </Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button
                  variant={confirmation.destructive ? "destructive" : "default"}
                  className="h-11"
                  onClick={() => {
                    confirmed.current = true;
                    confirmation.onConfirm();
                  }}
                >
                  {confirmation.confirmLabel}
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      ) : null}
    </AlertDialog.Root>
  );
}
