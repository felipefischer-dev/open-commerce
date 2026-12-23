import { CartItemStatus, DeliveryMethod } from "@open-commerce/shared";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
import { CheckoutDelivery } from "@/components/checkout-delivery";
import {
  CheckoutReview,
  hasProblem,
  Problems,
} from "@/components/checkout-review";
import { Retry } from "@/components/delivery-estimate";
import { Field, fieldId, fieldProps } from "@/components/field";
import { useAddressLookup } from "@/hooks/use-address-lookup";
import { changeCart } from "@/hooks/use-cart";
import { updateCheckoutForm, useCheckoutForm } from "@/hooks/use-checkout-form";
import { useQuote } from "@/hooks/use-quote";
import { attemptStore } from "@/lib/attempt-store";
import type { Cart } from "@/lib/cart";
import { cartMessage } from "@/lib/cart-texts";
import {
  currentOption,
  onlyOption,
  optionChange,
  priceChanges,
} from "@/lib/checkout-changes";
import { sendOrder } from "@/lib/checkout-client";
import {
  type CheckoutErrors,
  changeField,
  EMPTY_FORM,
  FIELD_ORDER,
  type FieldName,
  fieldError,
  findErrors,
  needsAddress,
  needsDocument,
  settleDestination,
  toOrderInput,
} from "@/lib/checkout-form";
import { contactAction } from "@/lib/contact";
import { nextAttempt } from "@/lib/order-attempt";
import { MAX_LENGTHS } from "@/lib/order-input";
import { isPaymentUrl } from "@/lib/payment-url";
import { isUncertain, sendUntilCreated } from "@/lib/send-order";
import { ShopperError, UNCERTAIN_ORDER } from "@/lib/shopper-error";
import { useStore } from "@/lib/store";
import type { CheckoutQuote, OrderInput } from "@/lib/types";

type TextField = Exclude<FieldName, "postalCode">;

const TWO_COLUMNS =
  "grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]";

/** A loja desligou a venda pelo site no meio do caminho. */
function SellingOff({ message }: { message: string }) {
  const contact = contactAction(useStore(), "Pedido", message);
  return (
    <div role="alert">
      <p className="max-w-prose text-lg">
        A loja não está fechando pedidos pelo site agora. Seus itens continuam
        no carrinho.
      </p>
      {contact ? (
        <a href={contact.href} className="mt-5 btn">
          Pedir {contact.channel}
        </a>
      ) : null}
    </div>
  );
}

export function Checkout({
  cart,
  onSending,
}: {
  cart: Cart;
  /** Com o pedido a caminho, o carrinho da tela não muda mais. */
  onSending: (cart: Cart | null) => void;
}) {
  const navigate = useNavigate();
  const form = useCheckoutForm();
  const lookup = useAddressLookup(form);
  const result = useQuote({ items: cart, destination: form.destination });
  const { quote, loading } = result;
  const [first, setFirst] = useState<CheckoutQuote | null>(null);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /** Vale na hora: o segundo clique chega antes de a tela mudar. */
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  if (quote && !first) setFirst(quote);

  const only =
    quote && !loading ? onlyOption(quote, result.destination !== null) : null;
  const chooseOnly = form.option === null ? only : null;
  useEffect(() => {
    if (chooseOnly) {
      updateCheckoutForm((now) => ({ ...now, option: chooseOnly }));
    }
  }, [chooseOnly]);

  if (!quote) {
    return result.error ? (
      <div role="alert">
        <p className="text-lg">{result.error}</p>
        <p>Seus itens continuam no carrinho.</p>
        <Retry onClick={result.retry} />
      </div>
    ) : (
      <p role="status" className="text-lg text-muted-foreground">
        Conferindo preços e estoque…
      </p>
    );
  }

  const known = new Map(quote.items.map((item) => [item.variantId, item]));
  const message = cartMessage(cart, known);
  if (!quote.enabled) return <SellingOff message={message} />;

  const option = currentOption(form.option, quote);
  const blocked = hasProblem(quote);
  const sellable = quote.items.some(
    ({ status }) => status === CartItemStatus.OK,
  );

  function bind(field: TextField) {
    return {
      ...fieldProps(field, errors[field]),
      value: form[field],
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        updateCheckoutForm((now) => changeField(now, field, value));
        clearError(field);
      },
      onBlur: () => {
        const error = fieldError(field, form[field]);
        if (error) setErrors((now) => ({ ...now, [field]: error }));
      },
    };
  }

  function clearError(field: FieldName | "option"): void {
    setErrors((now) => ({ ...now, [field]: undefined }));
  }

  async function send(order: Omit<OrderInput, "idempotencyKey">) {
    const attempt = nextAttempt(
      attemptStore.read(),
      JSON.stringify(order),
      Date.now(),
    );
    // Antes de mandar: se a página recarregar no meio, a chave é a mesma.
    attemptStore.write({ ...attempt, unsure: true });
    const controller = new AbortController();
    current.current = controller;
    setFailure(null);
    setSending(true);
    onSending(cart);
    try {
      const { token, paymentUrl } = await sendUntilCreated(
        sendOrder,
        { ...order, idempotencyKey: attempt.key },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      // No lugar desta página: o Voltar do Mercado Pago cai no pedido.
      await navigate(`/pedido/${token}`, { replace: true });
      attemptStore.write(null);
      const bought = new Set(cart.map(({ variantId }) => variantId));
      changeCart((now) => ({
        cart: now.filter(({ variantId }) => !bought.has(variantId)),
        notice: null,
      }));
      updateCheckoutForm(() => EMPTY_FORM);
      if (isPaymentUrl(paymentUrl)) window.location.assign(paymentUrl);
      else document.getElementById("conteudo")?.focus();
    } catch (error) {
      if (controller.signal.aborted) return;
      const known =
        error instanceof ShopperError
          ? error
          : new ShopperError(0, UNCERTAIN_ORDER);
      if (!isUncertain(known)) {
        attemptStore.write({ ...attempt, unsure: false });
      }
      // Preço, estoque ou entrega mudou: a tela mostra o que vale agora.
      if (known.status === 409) result.retry();
      setFailure(known.message);
      setSending(false);
      onSending(null);
    } finally {
      current.current = null;
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (current.current || !quote || blocked) return;
    const settled = updateCheckoutForm(settleDestination);
    const found = findErrors(settled, option, quote.deliveryOptions.length > 0);
    const wrong = FIELD_ORDER.find((field) => found[field] !== undefined);
    if (wrong) {
      // O campo pode aparecer só agora, junto com o erro.
      flushSync(() => {
        setErrors(found);
        setFailure(null);
      });
      document.getElementById(fieldId(wrong))?.focus();
      return;
    }
    setErrors({});
    if (!option) return;
    if (result.error) result.retry();
    const moved =
      option.method !== DeliveryMethod.PICKUP &&
      JSON.stringify(settled.destination) !==
        JSON.stringify(result.destination);
    if (loading || result.error || lookup.searching || moved) {
      setFailure(
        "Os valores ainda estão sendo conferidos. Veja o total e tente de novo.",
      );
      return;
    }
    void send(toOrderInput(settled, option, quote));
  }

  return (
    <>
      {blocked ? (
        <div className="mb-8">
          <Problems quote={quote} />
        </div>
      ) : null}
      {/* Os campos não têm `name`: nada iria para o endereço da página. */}
      <form onSubmit={submit} noValidate className={TWO_COLUMNS}>
        <div className="min-w-0">
          <section aria-labelledby="contato-titulo">
            <h2 id="contato-titulo" className="mb-4 title-small">
              Seus dados
            </h2>
            <Field field="name" label="Nome completo" error={errors.name}>
              <input
                {...bind("name")}
                type="text"
                autoComplete="name"
                maxLength={MAX_LENGTHS.name}
              />
            </Field>
            <Field
              field="email"
              label="E-mail"
              error={errors.email}
              hint="Para a loja falar com você sobre o pedido."
            >
              <input
                {...bind("email")}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={MAX_LENGTHS.email}
              />
            </Field>
            <Field
              field="phone"
              label="Telefone com DDD"
              error={errors.phone}
              hint="Para combinar a entrega ou a retirada."
            >
              <input
                {...bind("phone")}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={MAX_LENGTHS.phone}
              />
            </Field>
          </section>

          {sellable ? (
            <CheckoutDelivery
              form={form}
              errors={errors}
              lookup={{
                ...lookup,
                type: (text) => {
                  lookup.type(text);
                  clearError("postalCode");
                },
              }}
              result={result}
              option={option}
              change={optionChange(form.option, quote)}
              message={message}
              onCity={(city) => {
                updateCheckoutForm((now) => changeField(now, "city", city));
                clearError("city");
              }}
              onState={(state) => {
                updateCheckoutForm((now) =>
                  settleDestination(changeField(now, "state", state)),
                );
                clearError("state");
              }}
              onLeave={() => {
                if (!lookup.searching) updateCheckoutForm(settleDestination);
              }}
              onChoose={(chosen) => {
                updateCheckoutForm((now) => ({ ...now, option: chosen }));
                clearError("option");
              }}
            />
          ) : null}

          {needsAddress(option) ? (
            <section aria-labelledby="endereco" className="mt-8">
              <h2 id="endereco" className="mb-4 title-small">
                Endereço
              </h2>
              <Field field="street" label="Rua" error={errors.street}>
                <input
                  {...bind("street")}
                  type="text"
                  autoComplete="address-line1"
                  maxLength={MAX_LENGTHS.street}
                />
              </Field>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3">
                <Field field="number" label="Número" error={errors.number}>
                  <input
                    {...bind("number")}
                    type="text"
                    autoComplete="off"
                    maxLength={MAX_LENGTHS.number}
                  />
                </Field>
                <Field
                  field="complement"
                  label="Complemento"
                  optional
                  error={errors.complement}
                >
                  <input
                    {...bind("complement")}
                    type="text"
                    autoComplete="address-line2"
                    maxLength={MAX_LENGTHS.complement}
                  />
                </Field>
              </div>
              <Field field="district" label="Bairro" error={errors.district}>
                <input
                  {...bind("district")}
                  type="text"
                  autoComplete="address-level3"
                  maxLength={MAX_LENGTHS.district}
                />
              </Field>
              {needsDocument(option) ? (
                <Field
                  field="document"
                  label="CPF ou CNPJ"
                  error={errors.document}
                  hint="A transportadora exige para o envio."
                >
                  {/* Sem teclado numérico: o CNPJ novo tem letras. */}
                  <input
                    {...bind("document")}
                    type="text"
                    autoComplete="off"
                    maxLength={MAX_LENGTHS.document}
                  />
                </Field>
              ) : null}
            </section>
          ) : null}

          <section aria-labelledby="observacao" className="mt-8">
            <h2 id="observacao" className="mb-4 title-small">
              Recado para a loja
            </h2>
            <Field
              field="note"
              label="Observação"
              optional
              error={errors.note}
              hint="Não escreva senhas nem dados de cartão."
            >
              <textarea
                {...bind("note")}
                rows={3}
                maxLength={MAX_LENGTHS.note}
              />
            </Field>
          </section>
        </div>

        <div className="min-w-0">
          <CheckoutReview
            quote={quote}
            option={option}
            changes={first ? priceChanges(first, quote) : []}
            busy={loading || lookup.searching}
            sending={sending}
            failure={failure}
          />
        </div>
      </form>
    </>
  );
}
