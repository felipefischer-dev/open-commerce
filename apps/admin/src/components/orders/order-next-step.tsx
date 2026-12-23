import { formatPhone, OrderStatus } from "@open-commerce/shared";
import { MessageCircle, TriangleAlert } from "lucide-react";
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
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { ApiError, messageFrom } from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import {
  CHANGED_ELSEWHERE,
  canRefund,
  chargebackText,
  doneNotice,
  failureResult,
  failureText,
  guidance,
  hasTrackingField,
  needsArranging,
  nextStep,
  refundWarnings,
  TRACKING_CODE_MAX_LENGTH,
  whatsappUrl,
} from "@/lib/orders";
import type { Order } from "@/lib/types";
import { useIntegrations } from "@/queries/integrations.queries";
import { useAdvanceOrder } from "@/queries/orders.queries";

/**
 * Quando a situação muda, o botão vira o do passo seguinte no mesmo lugar: o
 * segundo clique de um clique duplo pularia uma etapa.
 */
const REPEAT_GUARD_MS = 800;

function ignoreHeldKey(event: KeyboardEvent): void {
  if (event.repeat) event.preventDefault();
}

export function OrderNextStep({
  order,
  onReload,
}: {
  order: Order;
  /** Lê o pedido de novo; falha se a API falhar. */
  onReload: () => Promise<Order>;
}) {
  const advance = useAdvanceOrder();
  const integrations = useIntegrations();
  const title = useRef<HTMLHeadingElement>(null);
  const acting = useRef(false);
  const lastChange = useRef(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<
    (Confirmation & { from: OrderStatus }) | null
  >(null);

  const { status } = order;
  const isRefunding =
    advance.isPending && advance.variables.to === OrderStatus.CANCELED;
  const step = nextStep(status, order.delivery.method);
  const { title: heading, text } = guidance(order);
  const trackingCode = (draft ?? order.trackingCode).trim();
  const showTracking = hasTrackingField(order);
  const isCorrection = showTracking && status === OrderStatus.SHIPPED;
  const unsavedTracking = isCorrection && trackingCode !== order.trackingCode;

  const guard = useLeaveGuard({
    edits: unsavedTracking,
    descriptions: false,
    uploading: false,
  });
  // Uma pergunta feita na situação antiga não vale mais: fecha.
  const isOutdated = asking !== null && asking.from !== status;

  useEffect(() => {
    if (!isOutdated) return;
    setAsking(null);
    setNotice("");
    setError(CHANGED_ELSEWHERE);
    title.current?.focus();
  }, [isOutdated]);

  // O botão usado some quando a situação nova não tem próximo passo.
  const lastStatus = useRef(status);
  const acted = useRef(false);
  useEffect(() => {
    if (lastStatus.current === status) return;
    lastStatus.current = status;
    // Vale também para a leitura automática, que troca o botão sem um clique.
    lastChange.current = Date.now();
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
      const saved = await advance.mutateAsync({
        id: order.id,
        from: status,
        to,
        ...(code === undefined ? {} : { trackingCode: code }),
      });
      setDraft(null);
      setNotice(
        to === status ? "Código de rastreio salvo." : doneNotice(saved),
      );
    } catch (cause) {
      await explain(cause, to);
    } finally {
      lastChange.current = Date.now();
      acting.current = false;
    }
  }

  async function explain(cause: unknown, to: OrderStatus): Promise<void> {
    // Quem explica a sessão vencida é o diálogo; depois dele, basta repetir.
    if (cause instanceof ApiError && cause.status === 401) return;
    const failure = {
      status: cause instanceof ApiError ? cause.status : 0,
      message: messageFrom(cause),
    };
    try {
      // A resposta pode ter se perdido com a mudança já feita.
      const current = await onReload();
      const result = failureResult({ from: status, to }, failure, current);
      if ("notice" in result) {
        setDraft(null);
        setNotice(result.notice);
      } else {
        setError(result.error);
      }
    } catch {
      setError(failureText({ from: status, to }, failure));
    }
  }

  function isRepeat(): boolean {
    return acting.current || Date.now() - lastChange.current < REPEAT_GUARD_MS;
  }

  function goForward(): void {
    if (!step || isRepeat()) return;
    if (!step.confirm) {
      const sendsCode = showTracking && trackingCode !== "";
      void send(step.to, sendsCode ? trackingCode : undefined);
      return;
    }
    setAsking({
      from: status,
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
      from: status,
      title: `Cancelar o pedido ${order.number}?`,
      description:
        "As unidades voltam ao estoque, e quem comprou não consegue mais pagar. Isso não pode ser desfeito.",
      confirmLabel: "Cancelar pedido",
      cancelLabel: "Manter pedido",
      destructive: true,
      onConfirm: () => void send(OrderStatus.CANCELED),
    });
  }

  function askRefund(): void {
    if (isRepeat()) return;
    const email = integrations.isError ? undefined : integrations.data?.email;
    setAsking({
      from: status,
      title: `Cancelar o pedido ${order.number} e devolver o dinheiro?`,
      description: refundWarnings(order, email).map((text) => (
        <p key={text}>{text}</p>
      )),
      confirmLabel: "Cancelar e devolver",
      cancelLabel: "Manter pedido",
      destructive: true,
      onConfirm: () => void send(OrderStatus.CANCELED),
    });
  }

  function saveTracking(event: FormEvent): void {
    event.preventDefault();
    if (acting.current) return;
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
      {order.payment?.chargedBack ? (
        <div className="mt-4 flex max-w-prose gap-3 rounded-md border border-destructive p-4">
          <TriangleAlert
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-destructive"
          />
          <div className="min-w-0">
            <p className="font-semibold">
              Quem comprou contestou a cobrança no cartão
            </p>
            <p className="mt-1">{chargebackText(status)}</p>
          </div>
        </div>
      ) : null}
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
          onKeyDown={ignoreHeldKey}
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
      {canRefund(status) ? (
        <div className="mt-6 border-t pt-4">
          <Button
            variant="outline"
            className="h-11 w-full aria-disabled:opacity-50 sm:w-auto"
            aria-disabled={advance.isPending}
            onClick={askRefund}
            onKeyDown={ignoreHeldKey}
          >
            {isRefunding ? "Cancelando…" : "Cancelar e devolver o dinheiro"}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        confirmation={isOutdated ? null : asking}
        onClose={() => setAsking(null)}
      />
      <ConfirmDialog
        confirmation={guard.confirmation}
        onClose={(confirmed) => {
          if (!confirmed) guard.stay();
        }}
      />
    </section>
  );
}
