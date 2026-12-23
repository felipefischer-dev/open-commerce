import type { StoreImageSlot } from "@open-commerce/shared";
import { useState } from "react";
import { ApiError, messageFrom } from "@/lib/api";
import { photoError } from "@/lib/photos";
import {
  useAddStoreImage,
  useRemoveStoreImage,
  useStore,
} from "@/queries/store.queries";

export type StorePhoto = ReturnType<typeof useStorePhoto>;

/** Envio e remoção da foto de um lugar da loja, salvos na hora. */
export function useStorePhoto(slot: StoreImageSlot) {
  const { refetch } = useStore({ enabled: false });
  const add = useAddStoreImage();
  const remove = useRemoveStoreImage();
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState("");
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
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) {
        // Já saiu em outra aba: busca o que a loja tem agora.
        await refetch();
        setStatus("A foto já tinha sido removida.");
        return true;
      }
      setError(messageFrom(cause));
      return false;
    } finally {
      setRemoving(false);
    }
  }

  return { busy: uploading || removing, uploading, status, error, send, drop };
}
