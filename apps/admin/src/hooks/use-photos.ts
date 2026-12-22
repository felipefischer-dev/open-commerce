import { useEffect, useRef, useState } from "react";
import { ApiError, messageFrom } from "@/lib/api";
import {
  addProblem,
  moveItem,
  type PhotoProblem,
  photoError,
} from "@/lib/photos";
import {
  useAddImage,
  useArrangeImages,
  useRemoveImage,
} from "@/queries/products.queries";

/**
 * Chamadas de foto, uma de cada vez: cada resposta traz a lista inteira, e duas
 * juntas deixariam na tela a que terminou por último.
 */
export function usePhotos(productId: string) {
  const add = useAddImage();
  const arrange = useArrangeImages();
  const remove = useRemoveImage();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<PhotoProblem[]>([]);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.current.then(task);
    queue.current = run.catch(() => undefined);
    return run;
  }

  /** Devolve se deu certo; o motivo da falha fica em `error`. */
  async function attempt(task: () => Promise<unknown>): Promise<boolean> {
    setError(null);
    try {
      await inOrder(task);
      return true;
    } catch (cause) {
      setError(cause);
      return false;
    }
  }

  async function send(files: File[], room: number): Promise<void> {
    let found: PhotoProblem[] = [];
    const fail = (message: string, file: File) => {
      found = addProblem(found, message, file.name);
      setProblems(found);
    };
    setProblems([]);
    setError(null);
    setStatus("");

    const valid = files.filter((file) => {
      const reason = photoError(file);
      if (reason) fail(reason, file);
      return reason === null;
    });
    for (const file of valid.slice(room)) {
      fail("Não coube no limite de fotos do produto", file);
    }
    const accepted = valid.slice(0, room);
    if (accepted.length === 0) return;

    setBusy(true);
    setUploading(true);
    let sent = 0;
    for (const [index, file] of accepted.entries()) {
      setStatus(`Enviando ${index + 1} de ${accepted.length}…`);
      try {
        await inOrder(() => add.mutateAsync({ id: productId, file }));
        sent += 1;
      } catch (cause) {
        fail(messageFrom(cause), file);
      }
    }
    setStatus(
      sent === 0
        ? ""
        : sent === 1
          ? "1 foto enviada."
          : `${sent} fotos enviadas.`,
    );
    setUploading(false);
    setBusy(false);
  }

  async function move(imageId: string, step: -1 | 1): Promise<boolean> {
    setBusy(true);
    setStatus("");
    const moved = await attempt(() =>
      arrange.mutateAsync({
        id: productId,
        change: (images) => moveItem(images, imageId, step),
      }),
    );
    if (moved) setStatus("Ordem das fotos salva.");
    setBusy(false);
    return moved;
  }

  async function drop(imageId: string): Promise<boolean> {
    setBusy(true);
    setStatus("");
    const removed = await attempt(() =>
      remove.mutateAsync({ id: productId, imageId }),
    );
    if (removed) setStatus("Foto removida.");
    setBusy(false);
    return removed;
  }

  /** Não trava os botões: o clique que tirou o foco do campo ainda vai chegar. */
  async function describe(imageId: string, alt: string): Promise<boolean> {
    const saved = await attempt(() =>
      arrange.mutateAsync({
        id: productId,
        change: (images) =>
          images.map((image) =>
            image.id === imageId ? { ...image, alt } : image,
          ),
      }),
    );
    if (saved && !uploading) setStatus("Descrição da foto salva.");
    return saved;
  }

  return {
    busy,
    uploading,
    status,
    problems,
    error: error === null ? null : messageFrom(error),
    /** As fotos da tela já não são as do servidor. */
    isStale:
      error instanceof ApiError &&
      (error.status === 409 || error.status === 404),
    clearError: () => setError(null),
    send,
    move,
    drop,
    describe,
  };
}
