import { useRef, useState } from "react";
import { messageFrom } from "@/lib/api";
import { photoError } from "@/lib/photos";
import {
  useRemoveTestimonialPhoto,
  useSaveTestimonialPhoto,
} from "@/queries/testimonials.queries";

export type TestimonialPhotoApi = ReturnType<typeof useTestimonialPhoto>;

/** Envio e remoção da foto, um de cada vez. A falha mantém a foto atual. */
export function useTestimonialPhoto(testimonialId: string) {
  const save = useSaveTestimonialPhoto();
  const remove = useRemoveTestimonialPhoto();
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const running = useRef(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);

  /** Devolve se deu certo; o motivo da falha fica em `error`. */
  async function run(
    task: () => Promise<unknown>,
    pending: string,
    done: string,
  ): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setError(null);
    setStatus(pending);
    try {
      await task();
      setStatus(done);
      return true;
    } catch (cause) {
      setStatus("");
      setError(messageFrom(cause));
      return false;
    } finally {
      running.current = false;
    }
  }

  async function send(file: File): Promise<void> {
    if (running.current) return;
    const reason = photoError(file);
    if (reason) {
      setStatus("");
      setError(reason);
      return;
    }
    await run(
      () => save.mutateAsync({ id: testimonialId, file }),
      "Enviando a foto…",
      "Foto salva.",
    );
  }

  return {
    busy: save.isPending || remove.isPending,
    uploading: save.isPending,
    status,
    error,
    send,
    drop: () =>
      run(
        () => remove.mutateAsync(testimonialId),
        "Removendo a foto…",
        "Foto removida.",
      ),
  };
}
