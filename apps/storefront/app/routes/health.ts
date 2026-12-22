/** Usada pelo healthcheck do container. */
export function loader() {
  return Response.json({ ok: true });
}
