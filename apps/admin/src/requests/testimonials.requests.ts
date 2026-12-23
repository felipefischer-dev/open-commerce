import { apiFetch } from "@/lib/api";
import type { Testimonial, Testimonials } from "@/lib/types";

export interface SaveTestimonialPayload
  extends Pick<Testimonial, "name" | "text" | "rating" | "source"> {
  /** A API só aceita com a autorização confirmada. */
  consent: true;
}

export type TestimonialSettings = Pick<Testimonials, "enabled">;

export async function listTestimonials(): Promise<Testimonials> {
  return apiFetch<Testimonials>("/testimonials");
}

export async function saveSettings(
  payload: TestimonialSettings,
): Promise<TestimonialSettings> {
  return apiFetch<TestimonialSettings>("/testimonials/settings", {
    method: "PUT",
    body: payload,
  });
}

export async function createTestimonial(
  payload: SaveTestimonialPayload,
): Promise<Testimonial> {
  return apiFetch<Testimonial>("/testimonials", {
    method: "POST",
    body: payload,
  });
}

export async function updateTestimonial(
  id: string,
  payload: SaveTestimonialPayload,
): Promise<Testimonial> {
  return apiFetch<Testimonial>(`/testimonials/${id}`, {
    method: "PUT",
    body: payload,
  });
}

export async function setVisibility(
  id: string,
  visible: boolean,
): Promise<Testimonial> {
  return apiFetch<Testimonial>(`/testimonials/${id}/visibility`, {
    method: "PUT",
    body: { visible },
  });
}

export async function deleteTestimonial(id: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/testimonials/${id}`, { method: "DELETE" });
}

export async function savePhoto(id: string, file: File): Promise<Testimonial> {
  const body = new FormData();
  body.set("file", file);
  return apiFetch<Testimonial>(`/testimonials/${id}/photo`, {
    method: "POST",
    body,
  });
}

export async function removePhoto(id: string): Promise<Testimonial> {
  return apiFetch<Testimonial>(`/testimonials/${id}/photo`, {
    method: "DELETE",
  });
}

export * as TestimonialsRequests from "./testimonials.requests";
