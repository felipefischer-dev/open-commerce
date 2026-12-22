/**
 * Roda `task` a cada intervalo, sem começar uma rodada com outra em andamento.
 * Devolve a função que para o relógio e espera a rodada em andamento.
 */
export function startRepeating(
  task: () => Promise<void>,
  intervalMs: number,
  onError: (error: unknown) => void,
): () => Promise<void> {
  let running: Promise<void> | null = null;

  const timer = setInterval(() => {
    if (running) return;
    running = task()
      .catch(onError)
      .finally(() => {
        running = null;
      });
  }, intervalMs);
  timer.unref();

  return async function stop() {
    clearInterval(timer);
    await running;
  };
}
