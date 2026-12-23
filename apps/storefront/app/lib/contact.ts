import type { Store } from "./types";

export function whatsappUrl(whatsapp: string, message?: string): string {
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/55${whatsapp}${query}`;
}

export interface ContactAction {
  href: string;
  channel: string;
}

/** Por onde pedir. Null quando a loja não informou nenhum contato. */
export function contactAction(
  store: Pick<Store, "whatsapp" | "email">,
  subject: string,
  message: string,
): ContactAction | null {
  if (store.whatsapp) {
    return {
      href: whatsappUrl(store.whatsapp, message),
      channel: "pelo WhatsApp",
    };
  }
  if (store.email) {
    const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    return { href: `mailto:${store.email}?${query}`, channel: "por e-mail" };
  }
  return null;
}
