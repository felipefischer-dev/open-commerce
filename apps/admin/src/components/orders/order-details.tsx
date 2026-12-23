import {
  DELIVERY_METHOD_LABELS,
  formatCents,
  formatDocument,
  formatPhone,
  ORDER_STATUS_LABELS,
} from "@open-commerce/shared";
import { Copy } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import {
  addressLines,
  deadlineText,
  paymentMethodLabel,
  whatsappUrl,
} from "@/lib/orders";
import type { Order, OrderAddress } from "@/lib/types";

const linkClass =
  "inline-flex min-h-11 max-w-full items-center rounded-sm font-medium underline underline-offset-4 outline-none wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring";

function Block({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="border-t py-5 first:border-t-0 first:pt-0"
    >
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <div className="mt-2 space-y-1 wrap-anywhere">{children}</div>
    </section>
  );
}

function Address({ address }: { address: OrderAddress }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const lines = addressLines(address);

  async function copy(): Promise<void> {
    try {
      // Sem HTTPS o navegador não oferece a área de transferência.
      await navigator.clipboard.writeText(lines.join("\n"));
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <div className="pt-3">
      <address className="not-italic">
        {lines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </address>
      <Button variant="outline" className="mt-3 h-11 bg-card" onClick={copy}>
        <Copy aria-hidden />
        Copiar endereço
      </Button>
      <p role="status" className="text-sm text-success not-empty:mt-2">
        {result === "copied" ? "Endereço copiado." : null}
      </p>
      <p role="alert" className="text-sm text-destructive not-empty:mt-2">
        {result === "failed"
          ? "Não foi possível copiar. Selecione o endereço e copie."
          : null}
      </p>
    </div>
  );
}

export function OrderDetails({ order }: { order: Order }) {
  const { customer, delivery, address, note, history, trackingCode, payment } =
    order;
  const method = DELIVERY_METHOD_LABELS[delivery.method];

  return (
    <div>
      <Block title="Entrega">
        <p className="font-medium">{method}</p>
        {delivery.name !== method ? <p>{delivery.name}</p> : null}
        {delivery.description ? (
          <p className="text-muted-foreground">{delivery.description}</p>
        ) : null}
        <p>Prazo: {deadlineText(order)}</p>
        {trackingCode ? <p>Rastreio: {trackingCode}</p> : null}
        {address ? <Address address={address} /> : null}
      </Block>
      <Block title="Quem comprou">
        <p className="font-medium">{customer.name}</p>
        {customer.document ? <p>{formatDocument(customer.document)}</p> : null}
        <p>
          <a href={`mailto:${customer.email}`} className={linkClass}>
            {customer.email}
          </a>
        </p>
        <p>
          <a
            href={whatsappUrl(customer.phone)}
            target="_blank"
            rel="noopener"
            className={linkClass}
          >
            WhatsApp {formatPhone(customer.phone)}
            <span className="sr-only"> (abre em outra aba)</span>
          </a>
        </p>
      </Block>
      {payment ? (
        <Block title="Pagamento">
          <p className="font-medium">{paymentMethodLabel(payment.method)}</p>
          <p className="tabular-nums">{formatCents(payment.amountCents)}</p>
          <p>Pago em {formatDateTime(payment.paidAt)}</p>
          {payment.refundedAt ? (
            <>
              <p className="font-medium">
                Devolução de {formatCents(payment.amountCents)} enviada pelo
                Mercado Pago em {formatDateTime(payment.refundedAt)}
              </p>
              <p className="text-sm text-muted-foreground">
                O prazo para chegar depende do meio usado. Acompanhe no Mercado
                Pago.
              </p>
            </>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Número no Mercado Pago: {payment.id}
          </p>
        </Block>
      ) : null}
      {note ? (
        <Block title="Observação de quem comprou">
          <p className="whitespace-pre-line">{note}</p>
        </Block>
      ) : null}
      <Block title="Histórico">
        <ol className="space-y-2">
          {history.map(({ status, at }) => (
            <li key={`${status}:${at}`}>
              <span className="block">{ORDER_STATUS_LABELS[status]}</span>
              <time
                dateTime={at}
                className="block text-sm text-muted-foreground"
              >
                {formatDateTime(at)}
              </time>
            </li>
          ))}
        </ol>
      </Block>
    </div>
  );
}
