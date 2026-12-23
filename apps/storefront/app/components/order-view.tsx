import {
  DeliveryMethod,
  formatPostalCode,
  ORDER_STATUS_LABELS,
  OrderStatus,
} from "@open-commerce/shared";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { OrderItems } from "@/components/order-items";
import { OrderTotals } from "@/components/order-totals";
import { PayNow } from "@/components/pay-now";
import { contactAction } from "@/lib/contact";
import { deliveryName } from "@/lib/delivery-texts";
import {
  formatMoment,
  isArranged,
  isPayable,
  orderText,
  shouldArrange,
} from "@/lib/order-texts";
import { useStore } from "@/lib/store";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/utils";

function Part({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="mb-3 title-small">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Tracking({ code }: { code: string }) {
  return (
    <p className="mt-3">
      Código de rastreio:{" "}
      <strong className="font-semibold wrap-anywhere select-all">{code}</strong>
    </p>
  );
}

/** Antes do pagamento é um aviso; depois dele, é o próximo passo. */
function Arrange({ order }: { order: Order }) {
  const contact = contactAction(
    useStore(),
    `Entrega do pedido ${order.number}`,
    `Olá! Quero combinar a entrega do pedido ${order.number}.`,
  );
  const next = shouldArrange(order);
  if (!next && order.status !== OrderStatus.AWAITING_PAYMENT) return null;
  return (
    <div className="mt-5">
      {next ? null : (
        <p className="max-w-prose">
          A entrega não está no total: o valor e o horário são combinados com a
          loja.
        </p>
      )}
      {contact ? (
        <a
          href={contact.href}
          className={cn(
            "mt-3 w-full cursor-pointer sm:w-auto",
            next ? "btn min-h-14" : "btn-quiet",
          )}
        >
          Combinar a entrega {contact.channel}
        </a>
      ) : null}
    </div>
  );
}

function Address({ order: { address, delivery } }: { order: Order }) {
  return (
    <div className="wrap-anywhere">
      <p className="font-semibold">{deliveryName(delivery)}</p>
      {delivery.description ? <p>{delivery.description}</p> : null}
      {address ? (
        <address className="mt-2 not-italic">
          {address.street}, {address.number}
          {address.complement ? `, ${address.complement}` : null}
          <br />
          {address.district}, {address.city}, {address.state}
          <br />
          CEP {formatPostalCode(address.postalCode)}
        </address>
      ) : null}
    </div>
  );
}

function Help({ order: { number, status } }: { order: Order }) {
  const contact = contactAction(
    useStore(),
    `Pedido ${number}`,
    `Olá! Preciso de ajuda com o pedido ${number}.`,
  );
  return (
    <Part id="ajuda" title="Ajuda">
      {contact ? (
        <p>
          <a href={contact.href} className="tap link">
            Falar com a loja {contact.channel}
          </a>
          , com o número {number}.
        </p>
      ) : (
        <p>Ao falar com a loja, informe o número {number}.</p>
      )}
      {status === OrderStatus.CANCELED ? null : (
        <p className="mt-3">
          Você pode desistir em até 7 dias depois de receber.{" "}
          <Link to="/trocas" className="tap underline underline-offset-4">
            Como desistir
          </Link>
        </p>
      )}
    </Part>
  );
}

/** Tudo de um pedido: o que acontece agora vem primeiro. */
export function OrderView({
  token,
  order,
  now,
  returned,
  onRefresh,
}: {
  token: string;
  order: Order;
  /** Hora do servidor. */
  now: number;
  /** Voltou agora do Mercado Pago. */
  returned: boolean;
  onRefresh: () => void;
}) {
  const { title, lines } = orderText(order, now);
  const payable = isPayable(order, now);
  const { method, description } = order.delivery;
  return (
    <>
      {/* A região já existe quando a situação muda: o leitor de tela avisa. */}
      <div role="status" className="max-w-prose">
        <h2 className="title-section">{title}</h2>
        {returned && payable ? (
          <p className="mt-3 text-lg font-semibold">
            Se você já pagou, a confirmação aparece aqui em instantes.
          </p>
        ) : null}
        {lines.map((line) => (
          <p key={line} className="mt-2 text-lg">
            {line}
          </p>
        ))}
        {method === DeliveryMethod.PICKUP &&
        order.status === OrderStatus.READY &&
        description ? (
          <p className="mt-2 text-lg font-semibold wrap-anywhere">
            {description}
          </p>
        ) : null}
        {order.trackingCode ? <Tracking code={order.trackingCode} /> : null}
      </div>
      {payable ? (
        <div className="mt-6">
          <PayNow
            token={token}
            paymentUrl={order.paymentUrl}
            onRefused={onRefresh}
          />
        </div>
      ) : null}
      {isArranged(order) ? <Arrange order={order} /> : null}
      <p className="mt-6 max-w-prose rounded-base bg-surface px-4 py-3 text-[0.9375rem]">
        Guarde o link desta página: é por ele que você acompanha o pedido. O
        link é só seu, porque quem abrir vê o pedido inteiro.
      </p>
      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Part id="itens" title="Itens">
          <OrderItems
            items={order.items.map((item) => ({
              ...item,
              id: `${item.slug}|${item.variantLabel}`,
            }))}
          />
          <OrderTotals
            subtotalCents={order.subtotalCents}
            delivery={{ priceCents: order.deliveryCents }}
            totalCents={order.totalCents}
          />
        </Part>
        <div className="grid min-w-0 content-start gap-y-10">
          <Part id="entrega" title="Entrega">
            <Address order={order} />
          </Part>
          <Part id="historico" title="Histórico">
            <ol className="grid gap-2">
              {order.history.map(({ status, at }) => (
                <li
                  key={`${status}${at}`}
                  className="flex flex-wrap justify-between gap-x-4"
                >
                  <span>{ORDER_STATUS_LABELS[status]}</span>
                  <time
                    dateTime={at}
                    className="text-muted-foreground tabular-nums"
                  >
                    {formatMoment(at)}
                  </time>
                </li>
              ))}
            </ol>
          </Part>
          <Help order={order} />
        </div>
      </div>
    </>
  );
}
