import { notFound } from "@/lib/api.server";

/** Sem rota, o React Router não roda loader nenhum e a página perde a loja. */
export function loader() {
  throw notFound();
}

/** Sem componente, a rota responderia o 404 sem a página de erro. */
export default function NotFound() {
  return null;
}
