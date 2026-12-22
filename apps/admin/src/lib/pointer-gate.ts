type Action = () => void;

/**
 * Segura ações enquanto um clique ou toque está no meio do caminho. Sem isso,
 * sair de um campo mostra um erro, a tela desce entre o aperto e a soltura, e o
 * clique não chega ao botão.
 *
 * `defer` roda a função depois que o clique da soltura foi entregue e devolve
 * como cancelar.
 */
export function createPointerGate(defer: (action: Action) => Action) {
  let pressed = false;
  let cancelRelease: Action | null = null;
  let waiting: Action[] = [];

  function open(): void {
    cancelRelease = null;
    pressed = false;
    const ready = waiting;
    waiting = [];
    for (const action of ready) action();
  }

  return {
    press(): void {
      // No toque, o navegador emite o aperto do mouse logo após a soltura.
      cancelRelease?.();
      cancelRelease = null;
      pressed = true;
    },
    release(): void {
      if (pressed && !cancelRelease) cancelRelease = defer(open);
    },
    /** Na hora, se não há aperto em andamento (teclado, por exemplo). */
    run(action: Action): void {
      if (pressed) waiting.push(action);
      else action();
    },
  };
}

const gate = createPointerGate((action) => {
  const timer = setTimeout(action);
  return () => clearTimeout(timer);
});

if (typeof window !== "undefined") {
  for (const type of ["pointerdown", "mousedown"]) {
    window.addEventListener(type, gate.press, true);
  }
  // Menu de contexto, arrasto e troca de janela podem engolir a soltura.
  for (const type of [
    "pointerup",
    "pointercancel",
    "mouseup",
    "contextmenu",
    "dragend",
    "blur",
  ]) {
    window.addEventListener(
      type,
      (event) => {
        if (type !== "blur" || event.target === window) gate.release();
      },
      true,
    );
  }
}

export const afterPointer = gate.run;
