import {
  formatCents,
  OrderCancelReason,
  OrderEmailKind,
  OrderStatus,
} from "@open-commerce/shared";
import { toSingleLine } from "../../internal/mailer.js";
import type { Order } from "../../models/order.model.js";

export interface OrderEmailContent {
  subject: string;
  text: string;
  html: string;
}

export type EmailOrder = Pick<
  Order,
  | "number"
  | "status"
  | "cancelReason"
  | "expiresAt"
  | "items"
  | "subtotalCents"
  | "deliveryCents"
  | "totalCents"
  | "productionDays"
  | "customer"
  | "delivery"
  | "note"
  | "trackingCode"
  | "payment"
>;

interface Links {
  /** Acompanhamento de quem comprou. */
  order: string;
  admin: string;
}

interface Message {
  subject: string;
  paragraphs: string[];
  link: { label: string; url: string };
}

const time = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? "");
}

function cancelText({ cancelReason, payment }: EmailOrder): string[] {
  const reason =
    cancelReason === OrderCancelReason.PAYMENT_EXPIRED
      ? "O prazo para pagar acabou e o pedido foi cancelado."
      : cancelReason === OrderCancelReason.REFUNDED
        ? "O pagamento foi devolvido e o pedido foi cancelado."
        : "A loja cancelou o seu pedido.";
  return payment?.refundedAt
    ? [
        reason,
        `Devolvemos ${formatCents(payment.amountCents)} pelo Mercado Pago, no mesmo meio que você usou para pagar.`,
      ]
    : [reason];
}

/**
 * O nome e a observação só aparecem para a loja. O e-mail de quem comprou não
 * foi confirmado: com texto livre, a loja serviria para mandar recado a terceiros.
 */
function toMessage(
  kind: OrderEmailKind,
  order: EmailOrder,
  links: Links,
): Message {
  const name = `Pedido nº ${order.number}`;
  const follow = { label: "Acompanhar o pedido", url: links.order };
  switch (kind) {
    case OrderEmailKind.RECEIVED: {
      const awaiting =
        order.status === OrderStatus.AWAITING_PAYMENT &&
        order.expiresAt !== null;
      return {
        subject: `${name} recebido`,
        paragraphs: [
          "Recebemos o seu pedido.",
          ...(awaiting && order.expiresAt
            ? [
                `Os itens ficam reservados até ${time.format(order.expiresAt)}, no horário de Brasília. Pague até lá para confirmar.`,
              ]
            : []),
        ],
        link: awaiting ? { ...follow, label: "Pagar e acompanhar" } : follow,
      };
    }
    case OrderEmailKind.PAID:
      return {
        subject: `${name}: pagamento confirmado`,
        paragraphs: [
          "Recebemos o pagamento. A loja já pode preparar o pedido.",
        ],
        link: follow,
      };
    case OrderEmailKind.NEW_ORDER:
      return {
        subject: `${name} pago: ${formatCents(order.totalCents)}`,
        paragraphs: [
          "Chegou um pedido pago.",
          `Cliente: ${toSingleLine(order.customer.name)}`,
          ...(order.note === "" ? [] : [`Observação: ${order.note}`]),
        ],
        link: { label: "Abrir o painel", url: links.admin },
      };
    case OrderEmailKind.READY:
      return {
        subject: `${name} pronto para retirada`,
        paragraphs: ["O seu pedido está pronto. Já pode vir buscar."],
        link: follow,
      };
    case OrderEmailKind.SHIPPED:
      return {
        subject: `${name} enviado`,
        paragraphs: [
          "O seu pedido saiu para entrega.",
          ...(order.trackingCode === ""
            ? []
            : [`Código de rastreio: ${order.trackingCode}`]),
        ],
        link: follow,
      };
    case OrderEmailKind.CANCELED:
      return {
        subject: `${name} cancelado`,
        paragraphs: cancelText(order),
        link: follow,
      };
  }
}

function describeItem(item: EmailOrder["items"][number]): string {
  const variant = item.variantLabel === "" ? "" : ` (${item.variantLabel})`;
  return `${item.quantity} × ${item.name}${variant}: ${formatCents(item.unitPriceCents * item.quantity)}`;
}

function describeTotals(order: EmailOrder): string[] {
  const { delivery, deliveryCents } = order;
  return [
    `Subtotal: ${formatCents(order.subtotalCents)}`,
    `Entrega: ${deliveryCents === null ? "a combinar com a loja" : formatCents(deliveryCents)}`,
    `Total: ${formatCents(order.totalCents)}`,
    `Forma de entrega: ${delivery.name}`,
    ...(delivery.description === "" ? [] : [delivery.description]),
  ];
}

/** Sem imagens nem rastreamento de abertura. */
export function renderOrderEmail(
  kind: OrderEmailKind,
  order: EmailOrder,
  links: Links,
): OrderEmailContent {
  const { subject, paragraphs, link } = toMessage(kind, order, links);
  const items = order.items.map(describeItem);
  const totals = describeTotals(order);

  const paragraph = (text: string) =>
    `<p style="white-space:pre-line">${escapeHtml(text)}</p>`;
  return {
    subject,
    text: [
      ...paragraphs,
      items.map((item) => `- ${item}`).join("\n"),
      totals.join("\n"),
      `${link.label}: ${link.url}`,
    ].join("\n\n"),
    html: [
      '<!doctype html><html lang="pt-BR"><body style="font-family:sans-serif;line-height:1.5">',
      ...paragraphs.map(paragraph),
      `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`,
      `<p>${totals.map(escapeHtml).join("<br>")}</p>`,
      `<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a></p>`,
      "</body></html>",
    ].join("\n"),
  };
}
