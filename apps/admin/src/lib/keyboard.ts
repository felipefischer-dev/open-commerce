import type { KeyboardEvent } from "react";

/** Enter faz `action` em vez de enviar o formulário. */
export function onEnter(event: KeyboardEvent, action: () => void): void {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  action();
}
