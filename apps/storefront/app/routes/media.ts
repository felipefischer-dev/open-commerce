import { notFound, requestApi } from "@/lib/api.server";
import type { Route } from "./+types/media";

const HEADERS = ["content-type", "content-length", "cache-control"];

/** Fotos no endereço da loja: a API não precisa ficar exposta. */
export async function loader({ params }: Route.LoaderArgs) {
  const response = await requestApi(
    `/media/${encodeURIComponent(params.file)}`,
  );
  if (response.status === 404) throw notFound();
  if (!response.ok) return new Response(null, { status: 502 });

  const headers = new Headers({ "x-content-type-options": "nosniff" });
  for (const name of HEADERS) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(response.body, { headers });
}
