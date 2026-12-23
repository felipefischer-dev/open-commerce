export interface BrowserStore<T> {
  /** O mesmo objeto enquanto nada mudar, como o React exige. */
  read(): T;
  write(value: T): void;
  subscribe(notify: () => void): () => void;
}

/**
 * Valor guardado no navegador. Com o armazenamento bloqueado ou cheio, vale na
 * memória até a página fechar.
 */
export function createBrowserStore<T>({
  storage,
  key,
  parse,
  empty,
}: {
  /** Função: no modo privado, só de tocar em `localStorage` já dá erro. */
  storage: () => Storage;
  key: string;
  parse: (text: string) => T;
  empty: T;
}): BrowserStore<T> {
  const listeners = new Set<() => void>();
  let parsed: { text: string; value: T } | null = null;
  let memory: { value: T } | null = null;

  function read(): T {
    if (memory) return memory.value;
    let text: string | null;
    try {
      text = storage().getItem(key);
    } catch {
      return empty;
    }
    if (text === null) return empty;
    if (parsed?.text !== text) parsed = { text, value: parse(text) };
    return parsed.value;
  }

  return {
    read,
    write(value) {
      try {
        storage().setItem(key, JSON.stringify(value));
        memory = null;
      } catch {
        memory = { value };
      }
      for (const notify of listeners) notify();
    },
    subscribe(notify) {
      const onStorage = (event: StorageEvent) => {
        // Sem chave: a outra aba limpou tudo.
        if (event.key === key || event.key === null) notify();
      };
      listeners.add(notify);
      window.addEventListener("storage", onStorage);
      // A página guardada pelo botão Voltar não recebe o aviso das outras abas.
      window.addEventListener("pageshow", notify);
      return () => {
        listeners.delete(notify);
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("pageshow", notify);
      };
    },
  };
}
