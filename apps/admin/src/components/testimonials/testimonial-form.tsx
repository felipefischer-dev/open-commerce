import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SaveBar } from "@/components/save-bar";
import { ConsentSection } from "@/components/testimonials/consent-section";
import { DeleteTestimonial } from "@/components/testimonials/delete-testimonial";
import { OriginSection } from "@/components/testimonials/origin-section";
import {
  PHOTO_SECTION,
  PhotoPlaceholder,
  PhotoSection,
} from "@/components/testimonials/photo-section";
import { QuoteSection } from "@/components/testimonials/quote-section";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { noticeState, useNotice } from "@/hooks/use-notice";
import { useSaveFocus } from "@/hooks/use-save-focus";
import { useTestimonialForm } from "@/hooks/use-testimonial-form";
import { useTestimonialPhoto } from "@/hooks/use-testimonial-photo";
import { ApiError, messageFrom } from "@/lib/api";
import type { Testimonial } from "@/lib/types";
import {
  useCreateTestimonial,
  useUpdateTestimonial,
} from "@/queries/testimonials.queries";

type TestimonialFormProps =
  | { testimonial: null }
  | { testimonial: Testimonial; onDeleted: () => void };

/** Cadastro e edição. Sem depoimento, é um cadastro. */
export function TestimonialForm(props: TestimonialFormProps) {
  const { testimonial } = props;
  const formId = useId();
  const navigate = useNavigate();
  const arrival = useNotice();
  const form = useTestimonialForm(testimonial);
  const photo = useTestimonialPhoto(testimonial?.id ?? "");
  const guard = useLeaveGuard({
    edits: form.dirty,
    descriptions: false,
    uploading: photo.uploading,
  });
  const create = useCreateTestimonial();
  const update = useUpdateTestimonial();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const saving = useRef(false);
  const isPending = create.isPending || update.isPending;
  const { saveButton, rememberFocus } = useSaveFocus(isPending);
  // Quem explica a sessão vencida é o diálogo; depois dele, basta salvar.
  const isSessionError = error instanceof ApiError && error.status === 401;

  // Só quem acabou de cadastrar chega com aviso, e o próximo passo é a foto.
  useEffect(() => {
    if (!arrival) return;
    const heading = document.querySelector<HTMLElement>(
      `[data-field="${PHOTO_SECTION}"]`,
    );
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [arrival]);

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (saving.current) return;
    setNotice(null);
    setError(null);
    const payload = form.submit();
    if (!payload) return;

    saving.current = true;
    rememberFocus();
    const onError = (cause: unknown) => {
      setError(cause);
      saving.current = false;
    };
    if (testimonial) {
      update.mutate(
        { id: testimonial.id, ...payload },
        {
          onSuccess: (saved) => {
            form.reset(saved);
            setNotice("Alterações salvas.");
            saving.current = false;
          },
          onError,
        },
      );
      return;
    }
    create.mutate(payload, {
      // A trava fica: a tela já está saindo.
      onSuccess: (created) => {
        guard.allowLeaving();
        navigate(`/depoimentos/${created.id}`, {
          replace: true,
          state: noticeState(
            "Depoimento cadastrado. Se o cliente autorizou, envie a foto.",
          ),
        });
      },
      onError,
    });
  }

  return (
    <>
      <form id={formId} noValidate onSubmit={save} className="mt-6">
        <fieldset disabled={isPending} className="contents">
          <QuoteSection form={form} />
          <OriginSection form={form} />
        </fieldset>
        {testimonial ? (
          <PhotoSection
            testimonial={testimonial}
            photo={photo}
            focusSection={() => form.focusField(PHOTO_SECTION)}
          />
        ) : (
          <PhotoPlaceholder />
        )}
        <fieldset disabled={isPending} className="contents">
          <ConsentSection
            form={form}
            consentedAt={testimonial?.consentedAt ?? null}
          />
        </fieldset>
      </form>
      {props.testimonial ? (
        <DeleteTestimonial
          testimonial={props.testimonial}
          onDeleted={() => {
            guard.allowLeaving();
            props.onDeleted();
          }}
        />
      ) : null}
      <SaveBar
        formId={formId}
        label={testimonial ? "Salvar alterações" : "Cadastrar depoimento"}
        pendingLabel={testimonial ? "Salvando…" : "Cadastrando…"}
        isPending={isPending}
        isDirty={form.dirty}
        notice={notice ?? arrival}
        error={error === null || isSessionError ? null : messageFrom(error)}
        onReload={null}
        reloadLabel=""
        buttonRef={saveButton}
      />
      <ConfirmDialog
        confirmation={guard.confirmation}
        onClose={(confirmed) => {
          if (!confirmed) guard.stay();
        }}
      />
    </>
  );
}
