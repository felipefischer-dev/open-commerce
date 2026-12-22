import { useRef, useState } from "react";
import { ApiError, messageFrom } from "@/lib/api";
import {
  addProblem,
  hasUnsavedDescription,
  moveItem,
  type PhotoProblem,
  photoError,
} from "@/lib/photos";
import type { Product, ProductImage } from "@/lib/types";
import {
  useAddImage,
  useArrangeImages,
  useRemoveImage,
} from "@/queries/products.queries";

/** As fotos da tela já não são as do servidor. */
function isStaleError(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 409 || error.status === 404)
  );
}

function withEntry<T>(
  map: ReadonlyMap<string, T>,
  id: string,
  value: T,
): ReadonlyMap<string, T> {
  return new Map(map).set(id, value);
}

function withoutEntry<T>(
  map: ReadonlyMap<string, T>,
  id: string,
): ReadonlyMap<string, T> {
  const next = new Map(map);
  next.delete(id);
  return next;
}

export type Photos = ReturnType<typeof usePhotos>;

/**
 * Chamadas de foto, uma de cada vez: cada resposta traz a lista inteira, e duas
 * juntas deixariam na tela a que terminou por último.
 */
export function usePhotos(productId: string, images: readonly ProductImage[]) {
  const add = useAddImage();
  const arrange = useArrangeImages();
  const remove = useRemoveImage();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** Enter, sair do campo e o botão podem pedir o mesmo salvamento. */
  const sendingDescriptions = useRef(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<PhotoProblem[]>([]);
  const [error, setError] = useState<unknown>(null);
  /** Descrições digitadas, por foto. Sem rascunho, vale a do servidor. */
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  /** Cada falha fica na foto dela até a descrição ser salva. */
  const [descriptionErrors, setDescriptionErrors] = useState<
    ReadonlyMap<string, unknown>
  >(new Map());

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

  function typeDescription(imageId: string, text: string): void {
    setDrafts((current) => withEntry(current, imageId, text));
  }

  /** Não trava os botões: as outras ações esperam a vez na fila. */
  async function saveDescription(
    imageId: string,
    current: readonly ProductImage[] = images,
  ): Promise<void> {
    const draft = drafts.get(imageId);
    const image = current.find(({ id }) => id === imageId);
    if (draft === undefined || !image) return;
    const alt = draft.trim();
    if (alt !== image.alt) {
      if (sendingDescriptions.current.get(imageId) === alt) return;
      sendingDescriptions.current.set(imageId, alt);
      try {
        await inOrder(() =>
          arrange.mutateAsync({
            id: productId,
            change: (latest) =>
              latest.map((item) =>
                item.id === imageId ? { ...item, alt } : item,
              ),
          }),
        );
        if (!uploading) setStatus("Descrição da foto salva.");
      } catch (cause) {
        setDescriptionErrors((errors) => withEntry(errors, imageId, cause));
        return;
      } finally {
        sendingDescriptions.current.delete(imageId);
      }
    }
    setDescriptionErrors((errors) => withoutEntry(errors, imageId));
    // Se a pessoa voltou a digitar durante o envio, o texto novo continua.
    setDrafts((latest) =>
      latest.get(imageId) === draft ? withoutEntry(latest, imageId) : latest,
    );
  }

  const staleDescriptions = [...descriptionErrors]
    .filter(([, cause]) => isStaleError(cause))
    .map(([imageId]) => imageId);

  /** Busca as fotos atuais e tenta de novo as descrições que não entraram. */
  async function refresh(read: () => Promise<Product>): Promise<void> {
    setError(null);
    try {
      const product = await read();
      for (const imageId of staleDescriptions) {
        await saveDescription(imageId, product.images);
      }
    } catch (cause) {
      setError(cause);
    }
  }

  const present = new Set(images.map(({ id }) => id));

  return {
    busy,
    uploading,
    status,
    problems,
    error: error === null ? null : messageFrom(error),
    isStale:
      isStaleError(error) || staleDescriptions.some((id) => present.has(id)),
    unsavedDescriptions: hasUnsavedDescription(images, drafts),
    draftOf: (imageId: string) => drafts.get(imageId),
    descriptionErrorOf: (imageId: string) =>
      descriptionErrors.has(imageId)
        ? messageFrom(descriptionErrors.get(imageId))
        : undefined,
    refresh,
    send,
    move,
    drop,
    typeDescription,
    saveDescription,
  };
}
