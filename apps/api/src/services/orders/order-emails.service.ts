import { OrderEmailKind, OrderStatus } from "@open-commerce/shared";
import type { Types } from "mongoose";
import { env, mailConfig } from "../../infra/env.js";
import { createMailer } from "../../internal/mailer.js";
import { type OrderEmail, OrderModel } from "../../models/order.model.js";
import { failureReason } from "../../utils/errors.js";
import { StoreService } from "../store/store.service.js";
import { renderOrderEmail } from "./order-email-content.js";

const MAX_ATTEMPTS = 5;
/** Também é quanto dura a vez de quem está enviando. */
const RETRY_MS = 5 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;
/** E-mails por rodada; o resto fica para a seguinte. */
const FLUSH_LIMIT = 50;

const send = mailConfig ? createMailer(mailConfig) : null;

/**
 * Trecho do `$push` que põe os e-mails na fila, na mesma escrita que muda a
 * situação. Vazio com os e-mails desligados.
 */
export function queued(
  now: Date,
  ...kinds: OrderEmailKind[]
): { emails?: { $each: OrderEmail[] } } {
  if (mailConfig === null) return {};
  return {
    emails: {
      $each: kinds.map((kind) => ({
        kind,
        queuedAt: now,
        attempts: 0,
        nextAt: now,
      })),
    },
  };
}

/** Fica com a vez de enviar um e-mail. A escrita condicional deixa só um ficar. */
async function claimNext(now: Date) {
  while (true) {
    const order = await OrderModel.findOne({ "emails.nextAt": { $lte: now } })
      .sort({ "emails.nextAt": 1 })
      .select("emails")
      .lean();
    const due = order?.emails.find(({ nextAt }) => nextAt <= now);
    if (!order || !due) return null;

    const { kind, attempts, nextAt } = due;
    const email = {
      kind,
      attempts: attempts + 1,
      nextAt: new Date(now.getTime() + RETRY_MS),
    };
    const claimed = await OrderModel.findOneAndUpdate(
      { _id: order._id, emails: { $elemMatch: { kind, attempts, nextAt } } },
      {
        $set: {
          "emails.$.attempts": email.attempts,
          "emails.$.nextAt": email.nextAt,
        },
      },
      { returnDocument: "after" },
    ).lean();
    // Outra rodada pegou este: procura o próximo.
    if (claimed) {
      // Falta nos e-mails gravados antes deste campo existir.
      return { order: claimed, email, queuedAt: due.queuedAt ?? nextAt };
    }
  }
}

type Claim = NonNullable<Awaited<ReturnType<typeof claimNext>>>;

/** Falso quando não foi; o motivo vai para o log. */
async function trySend({ order, email }: Claim): Promise<boolean> {
  if (mailConfig === null || send === null) return false;
  try {
    const store = await StoreService.read();
    const to =
      email.kind === OrderEmailKind.NEW_ORDER
        ? store.email
        : order.customer.email;
    // A loja pode não ter informado um e-mail.
    if (to === "") return true;
    await send({
      senderName: store.name || "Loja",
      to,
      ...renderOrderEmail(email.kind, order, {
        order: `${mailConfig.storeUrl}/pedido/${order.token}`,
        admin: new URL(`/pedidos/${order._id}`, env.ADMIN_ORIGIN).href,
      }),
    });
    return true;
  } catch (error) {
    console.error(
      `Falha no e-mail ${email.kind} do pedido ${order._id}, tentativa ${email.attempts} de ${MAX_ATTEMPTS}: ${failureReason(error)}`,
    );
    return false;
  }
}

/** O pedido já passou da situação que o e-mail conta. */
function isOutdated(kind: OrderEmailKind, status: OrderStatus): boolean {
  switch (kind) {
    case OrderEmailKind.RECEIVED:
      return status !== OrderStatus.AWAITING_PAYMENT;
    case OrderEmailKind.CANCELED:
      return false;
    default:
      return status === OrderStatus.CANCELED;
  }
}

/** Envia o que está na fila e já pode ir. `signal` para antes do próximo. */
export async function flush(
  now = new Date(),
  signal?: AbortSignal,
): Promise<void> {
  if (mailConfig === null) return;
  for (let count = 0; count < FLUSH_LIMIT; count += 1) {
    if (signal?.aborted) return;
    const claim = await claimNext(now);
    if (claim === null) return;
    const { order, email, queuedAt } = claim;
    if (isOutdated(email.kind, order.status)) {
      await dequeue(order._id, email);
      continue;
    }
    // Com o SMTP desligado por um tempo, a fila guarda avisos antigos.
    if (now.getTime() - queuedAt.getTime() > MAX_AGE_MS) {
      await dequeue(order._id, email);
      console.error(
        `E-mail ${email.kind} do pedido ${order._id} descartado: mais de um dia na fila`,
      );
      continue;
    }
    // Acima do limite, o processo caiu durante a última tentativa.
    const sent = email.attempts <= MAX_ATTEMPTS && (await trySend(claim));
    if (!sent && email.attempts < MAX_ATTEMPTS) continue;
    await dequeue(order._id, email);
    if (!sent) {
      console.error(
        `Desistência do e-mail ${email.kind} do pedido ${order._id}`,
      );
    }
  }
}

async function dequeue(
  orderId: Types.ObjectId,
  email: Claim["email"],
): Promise<void> {
  await OrderModel.updateOne(
    { _id: orderId },
    { $pull: { emails: { ...email } } },
  );
}

export * as OrderEmailsService from "./order-emails.service.js";
