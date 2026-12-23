import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import type { Testimonial, Testimonials } from "@/lib/types";
import {
  type SaveTestimonialPayload,
  type TestimonialSettings,
  TestimonialsRequests,
} from "@/requests/testimonials.requests";

export const useTestimonials = createQuery<Testimonials>({
  queryKey: ["testimonials"],
  fetcher: () => TestimonialsRequests.listTestimonials(),
});

/** Também depois de uma falha: a resposta pode ter se perdido com tudo salvo. */
function invalidateTestimonials(): void {
  queryClient.invalidateQueries({ queryKey: useTestimonials.getKey() });
}

async function writeCache(
  change: (current: Testimonials) => Testimonials,
): Promise<void> {
  const queryKey = useTestimonials.getKey();
  // Uma leitura que saiu antes da gravação traria a versão antiga de volta.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Testimonials>(
    queryKey,
    (current) => current && change(current),
  );
}

/**
 * Cada gravação guarda só os campos que ela mudou: o envio de uma foto pode
 * terminar depois do salvamento e trazer o texto de antes.
 */
function patchItem(id: string, changes: Partial<Testimonial>): Promise<void> {
  return writeCache((current) => ({
    ...current,
    items: current.items.map((item) =>
      item.id === id ? { ...item, ...changes } : item,
    ),
  }));
}

export const useSaveTestimonialSettings = createMutation({
  mutationFn: (payload: TestimonialSettings) =>
    TestimonialsRequests.saveSettings(payload),
  onSuccess: ({ enabled }: TestimonialSettings) =>
    writeCache((current) => ({ ...current, enabled })),
  onSettled: invalidateTestimonials,
});

export const useCreateTestimonial = createMutation({
  mutationFn: (payload: SaveTestimonialPayload) =>
    TestimonialsRequests.createTestimonial(payload),
  onSuccess: (created: Testimonial) =>
    writeCache((current) => ({
      ...current,
      items: [created, ...current.items.filter(({ id }) => id !== created.id)],
    })),
  onSettled: invalidateTestimonials,
});

export const useUpdateTestimonial = createMutation({
  mutationFn: ({ id, ...payload }: SaveTestimonialPayload & { id: string }) =>
    TestimonialsRequests.updateTestimonial(id, payload),
  onSuccess: ({ id, name, text, rating, source, consentedAt }: Testimonial) =>
    patchItem(id, { name, text, rating, source, consentedAt }),
  onSettled: invalidateTestimonials,
});

export const useSetTestimonialVisibility = createMutation({
  mutationFn: ({ id, visible }: { id: string; visible: boolean }) =>
    TestimonialsRequests.setVisibility(id, visible),
  onSuccess: ({ id, visible }: Testimonial) => patchItem(id, { visible }),
  onSettled: invalidateTestimonials,
});

export const useDeleteTestimonial = createMutation({
  mutationFn: (id: string) => TestimonialsRequests.deleteTestimonial(id),
  onSuccess: (_result, id) =>
    writeCache((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== id),
    })),
  onSettled: invalidateTestimonials,
});

export const useSaveTestimonialPhoto = createMutation({
  mutationFn: ({ id, file }: { id: string; file: File }) =>
    TestimonialsRequests.savePhoto(id, file),
  onSuccess: ({ id, photo }: Testimonial) => patchItem(id, { photo }),
  onSettled: invalidateTestimonials,
});

export const useRemoveTestimonialPhoto = createMutation({
  mutationFn: (id: string) => TestimonialsRequests.removePhoto(id),
  onSuccess: ({ id, photo }: Testimonial) => patchItem(id, { photo }),
  onSettled: invalidateTestimonials,
});
