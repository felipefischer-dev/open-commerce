/**
 * Roda `task` a cada intervalo, sem começar uma rodada com outra em andamento.
 * Devolve a função que para o relógio e espera a rodada em andamento, que pode
 * olhar o `signal` para acabar antes.
 */
export function startRepeating(
  task: (signal: AbortSignal) => Promise<void>,
  intervalMs: number,
  onError: (error: unknown) => void,
): () => Promise<void> {
  let running: Promise<void> | null = null;
  const stopping = new AbortController();

  const timer = setInterval(() => {
    if (running) return;
    running = task(stopping.signal)
      .catch(onError)
      .finally(() => {
        running = null;
      });
  }, intervalMs);
  timer.unref();

  return async function stop() {
    clearInterval(timer);
    stopping.abort();
    await running;
  };
}
