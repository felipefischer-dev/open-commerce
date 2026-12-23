import type { StoreImageSlot } from "@open-commerce/shared";
import { useState } from "react";
import { ApiError, messageFrom } from "@/lib/api";
import { photoError } from "@/lib/photos";
import { useAddStoreImage, useRemoveStoreImage } from "@/queries/store.queries";

export type StorePhoto = ReturnType<typeof useStorePhoto>;

/** Envio e remoção da foto de um lugar da loja, salvos na hora. */
export function useStorePhoto(slot: StoreImageSlot) {
  const add = useAddStoreImage();
  const remove = useRemoveStoreImage();
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState("");
  /** Foto enviada depois da última conferência da descrição. */
  const [unchecked, setUnchecked] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File): Promise<void> {
    setStatus("");
    const reason = photoError(file);
    setError(reason);
    if (reason) return;
    setUploading(true);
    setStatus("Enviando a foto…");
    try {
      await add.mutateAsync({ slot, file });
      setStatus("Foto enviada.");
      setUnchecked(file);
    } catch (cause) {
      setStatus("");
      setError(messageFrom(cause));
    }
    setUploading(false);
  }

  /** Devolve se a foto saiu; o motivo da falha fica em `error`. */
  async function drop(): Promise<boolean> {
    setStatus("");
    setError(null);
    setRemoving(true);
    try {
      await remove.mutateAsync(slot);
      setStatus("Foto removida.");
      setUnchecked(null);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) {
        setStatus("A foto já tinha sido removida.");
        setUnchecked(null);
        return true;
      }
      setError(messageFrom(cause));
      return false;
    } finally {
      setRemoving(false);
    }
  }

  /** Vale para a foto vista na chamada: uma enviada depois continua pendente. */
  function markChecked(): void {
    setUnchecked((latest) => (latest === unchecked ? null : latest));
  }

  return {
    busy: uploading || removing,
    uploading,
    status,
    unchecked: unchecked !== null,
    error,
    send,
    drop,
    markChecked,
  };
}
