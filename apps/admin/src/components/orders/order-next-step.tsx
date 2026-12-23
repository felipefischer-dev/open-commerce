import {
  formatPhone,
  ORDER_STATUS_LABELS,
  OrderStatus,
} from "@open-commerce/shared";
import { MessageCircle } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { ApiError, messageFrom } from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import {
  guidance,
  hasTrackingField,
  needsArranging,
  nextStep,
  TRACKING_CODE_MAX_LENGTH,
  whatsappUrl,
} from "@/lib/orders";
import type { Order } from "@/lib/types";
import { useAdvanceOrder } from "@/queries/orders.queries";

/**
 * Depois de avançar, o botão vira o do passo seguinte no mesmo lugar: o segundo
 * clique de um clique duplo pularia uma etapa.
 */
const REPEAT_GUARD_MS = 800;

function ignoreHeldKey(event: KeyboardEvent): void {
  if (event.repeat) event.preventDefault();
}

function doneNotice(status: OrderStatus): string {
  return status === OrderStatus.CANCELED
    ? "Pedido cancelado."
    : `Situação alterada para: ${ORDER_STATUS_LABELS[status]}.`;
}

export function OrderNextStep({
  order,
  onReload,
}: {
  order: Order;
  /** Lê o pedido de novo; falha se a API falhar. */
  onReload: () => Promise<unknown>;
}) {
  const advance = useAdvanceOrder();
  const title = useRef<HTMLHeadingElement>(null);
  const acting = useRef(false);
  const lastDone = useRef(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<Confirmation | null>(null);

  const { status } = order;
  const step = nextStep(status, order.delivery.method);
  const { title: heading, text } = guidance(order);
  const trackingCode = (draft ?? order.trackingCode).trim();
  const showTracking = hasTrackingField(order);
  const isCorrection = showTracking && status === OrderStatus.SHIPPED;
  const unsavedTracking = isCorrection && trackingCode !== order.trackingCode;

  // O botão usado some quando a situação nova não tem próximo passo.
  const lastStatus = useRef(status);
  const acted = useRef(false);
  useEffect(() => {
    if (lastStatus.current === status) return;
    lastStatus.current = status;
    if (!acted.current) return;
    acted.current = false;
    if (document.activeElement === document.body) title.current?.focus();
  }, [status]);

  async function send(to: OrderStatus, code?: string): Promise<void> {
    if (acting.current) return;
    acting.current = true;
    acted.current = to !== status;
    setNotice("");
    setError("");
    try {
      await advance.mutateAsync({
        id: order.id,
        from: status,
        to,
        ...(code === undefined ? {} : { trackingCode: code }),
      });
      lastDone.current = Date.now();
      setDraft(null);
      setNotice(to === status ? "Código de rastreio salvo." : doneNotice(to));
    } catch (cause) {
      await explain(cause);
    } finally {
      acting.current = false;
    }
  }

  async function explain(cause: unknown): Promise<void> {
    // Quem explica a sessão vencida é o diálogo; depois dele, basta repetir.
    if (cause instanceof ApiError && cause.status === 401) return;
    if (!(cause instanceof ApiError && cause.status === 409)) {
      setError(messageFrom(cause));
      return;
    }
    try {
      await onReload();
      setError(`${cause.message} A tela já mostra a situação atual.`);
    } catch {
      setError(cause.message);
    }
  }

  function isRepeat(): boolean {
    return acting.current || Date.now() - lastDone.current < REPEAT_GUARD_MS;
  }

  function goForward(): void {
    if (!step || isRepeat()) return;
    if (!step.confirm) {
      const sendsCode = showTracking && trackingCode !== "";
      void send(step.to, sendsCode ? trackingCode : undefined);
      return;
    }
    setAsking({
      title: `Marcar o pedido ${order.number} como entregue?`,
      description: (
        <>
          <p>Isso não pode ser desfeito.</p>
          {unsavedTracking ? (
            <p>O código de rastreio que você mudou ainda não foi salvo.</p>
          ) : null}
        </>
      ),
      confirmLabel: step.label,
      onConfirm: () => void send(step.to),
    });
  }

  function askCancel(): void {
    if (isRepeat()) return;
    setAsking({
      title: `Cancelar o pedido ${order.number}?`,
      description:
        "As unidades voltam ao estoque, e quem comprou não consegue mais pagar. Isso não pode ser desfeito.",
      confirmLabel: "Cancelar pedido",
      cancelLabel: "Manter pedido",
      destructive: true,
      onConfirm: () => void send(OrderStatus.CANCELED),
    });
  }

  function saveTracking(event: FormEvent): void {
    event.preventDefault();
    if (isRepeat()) return;
    if (unsavedTracking) {
      void send(status, trackingCode);
      return;
    }
    setError("");
    setNotice("Este código já está salvo.");
  }

  const trackingField = (
    <FormField
      label="Código de rastreio"
      hint={
        isCorrection
          ? "Quem comprou vê este código na página do pedido."
          : "Opcional. Dá para informar depois de enviar."
      }
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      maxLength={TRACKING_CODE_MAX_LENGTH}
      value={draft ?? order.trackingCode}
      onChange={(event) => setDraft(event.target.value)}
    />
  );

  return (
    <section
      aria-labelledby="next-step"
      className="mt-6 rounded-lg border bg-card p-4 sm:p-6"
    >
      <h2
        ref={title}
        id="next-step"
        tabIndex={-1}
        className="scroll-mt-4 text-lg font-semibold outline-none"
      >
        {heading}
      </h2>
      <p className="mt-1 max-w-prose text-muted-foreground">{text}</p>
      {status === OrderStatus.AWAITING_PAYMENT && order.expiresAt ? (
        <p className="mt-3 max-w-prose">
          O pedido espera o pagamento até{" "}
          <strong className="font-semibold">
            {formatDateTime(order.expiresAt)}
          </strong>
          . Depois disso, é cancelado sozinho.
        </p>
      ) : null}
      {needsArranging(order) ? (
        <div className="mt-4 max-w-prose space-y-3 rounded-md border border-input p-4">
          <p>
            Combine o horário e o valor da entrega com {order.customer.name}{" "}
            pelo WhatsApp antes de enviar.
          </p>
          <Button asChild variant="outline" className="h-11">
            <a
              href={whatsappUrl(order.customer.phone)}
              target="_blank"
              rel="noopener"
            >
              <MessageCircle aria-hidden />
              Abrir conversa: {formatPhone(order.customer.phone)}
              <span className="sr-only"> (abre em outra aba)</span>
            </a>
          </Button>
        </div>
      ) : null}
      {showTracking ? (
        isCorrection ? (
          <form
            onSubmit={saveTracking}
            className="mt-4 max-w-md space-y-3 border-b pb-5"
          >
            {trackingField}
            <Button
              type="submit"
              variant="outline"
              className="h-11 aria-disabled:opacity-50"
              aria-disabled={advance.isPending}
              onKeyDown={ignoreHeldKey}
            >
              Salvar código
            </Button>
          </form>
        ) : (
          <div className="mt-4 max-w-md">{trackingField}</div>
        )
      ) : null}
      {step ? (
        <Button
          className="mt-5 h-11 w-full aria-disabled:opacity-50 sm:w-auto"
          aria-disabled={advance.isPending}
          onClick={goForward}
          onKeyDown={ignoreHeldKey}
        >
          {step.label}
        </Button>
      ) : null}
      {status === OrderStatus.AWAITING_PAYMENT ? (
        <Button
          variant="outline"
          className="mt-5 h-11 w-full aria-disabled:opacity-50 sm:w-auto"
          aria-disabled={advance.isPending}
          onClick={askCancel}
        >
          Cancelar pedido
        </Button>
      ) : null}
      <p role="status" className="text-success not-empty:mt-3">
        {notice}
      </p>
      <p role="alert" className="text-destructive not-empty:mt-3">
        {error}
      </p>
      <ConfirmDialog confirmation={asking} onClose={() => setAsking(null)} />
    </section>
  );
}
