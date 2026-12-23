import { type SubmitEvent, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { CheckoutDelivery } from "@/components/checkout-delivery";
import { CheckoutReview, Problems } from "@/components/checkout-review";
import { Retry } from "@/components/delivery-estimate";
import { Field, fieldId, fieldProps } from "@/components/field";
import { useAddressLookup } from "@/hooks/use-address-lookup";
import { updateCheckoutForm, useCheckoutForm } from "@/hooks/use-checkout-form";
import { useQuote } from "@/hooks/use-quote";
import { useSubmitOrder } from "@/hooks/use-submit-order";
import { attemptStore } from "@/lib/attempt-store";
import type { Cart } from "@/lib/cart";
import { cartMessage } from "@/lib/cart-texts";
import {
  currentOption,
  hasProblem,
  onlyOption,
  optionChange,
  priceChanges,
  waitingOption,
} from "@/lib/checkout-changes";
import {
  type CheckoutErrors,
  type CheckoutForm,
  changeField,
  FIELD_ORDER,
  type FieldName,
  fieldError,
  needsAddress,
  needsDocument,
  settleDestination,
} from "@/lib/checkout-form";
import { contactAction } from "@/lib/contact";
import { isUnlikeDoubts, openDoubts, repeatedKey } from "@/lib/order-attempt";
import { MAX_LENGTHS } from "@/lib/order-input";
import { isCalculated } from "@/lib/quote-checks";
import { UNCERTAIN_ORDER } from "@/lib/shopper-error";
import { useStore } from "@/lib/store";
import { orderContent } from "@/lib/submit-order";
import type { CheckoutQuote } from "@/lib/types";
import { cn } from "@/lib/utils";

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
  const typed = useCheckoutForm();
  const lookup = useAddressLookup(typed);
  const { submit } = useSubmitOrder();
  /** O pedido a caminho. Até a resposta, a tela é a do que foi enviado. */
  const [sent, setSent] = useState<CheckoutForm | null>(null);
  const sending = sent !== null;
  const form = sent ?? typed;
  const result = useQuote({ items: cart, destination: form.destination });
  const { quote, loading } = result;
  const [first, setFirst] = useState<CheckoutQuote | null>(null);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  if (quote && !first) setFirst(quote);

  const hasDestination = result.destination !== null;
  const only = quote && !loading ? onlyOption(quote, hasDestination) : null;
  const chooseOnly = form.option === null ? only : null;
  useEffect(() => {
    if (!chooseOnly) return;
    updateCheckoutForm((now) => ({ ...now, option: chooseOnly }));
    setErrors((now) => ({ ...now, option: undefined }));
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
  const waiting = waitingOption(form.option, quote, hasDestination);
  const addressed = option ?? waiting;
  const blocked = hasProblem(quote);

  const now = Date.now();
  const attempts = attemptStore.read();
  const content =
    option && orderContent(settleDestination(form), option, quote);
  const repeated = content && repeatedKey(attempts, content, now);
  /** Um envio sem resposta, além do que o botão repetiria agora. */
  const doubt = openDoubts(attempts, now).some(({ key }) => key !== repeated);
  const unlike = content !== null && isUnlikeDoubts(attempts, content, now);

  function edit(change: (form: CheckoutForm) => CheckoutForm): void {
    if (!sending) updateCheckoutForm(change);
  }

  function bind(field: TextField) {
    return {
      ...fieldProps(field, errors[field], sending),
      readOnly: sending,
      value: form[field],
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        edit((now) => changeField(now, field, value));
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

  function send(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!quote || sending) return;
    const settled = updateCheckoutForm(settleDestination);
    const { searching } = lookup;
    const draft = { cart, form: settled, quote, option, waiting, result };
    void submit(
      { ...draft, searching },
      {
        invalid(found) {
          // O campo pode aparecer só agora, junto com o erro.
          flushSync(() => {
            setErrors(found);
            setFailure(null);
          });
          const wrong = FIELD_ORDER.find((field) => found[field] !== undefined);
          if (wrong) document.getElementById(fieldId(wrong))?.focus();
        },
        sending() {
          setErrors({});
          setFailure(null);
          setSent(settled);
          onSending(cart);
        },
        failed(text, outdated) {
          setErrors({});
          setFailure(text);
          setSent(null);
          onSending(null);
          // A tela passa a mostrar o que vale agora.
          if (outdated) result.retry();
        },
      },
    );
  }

  return (
    <>
      {blocked ? (
        <div className="mb-8">
          <Problems quote={quote} />
        </div>
      ) : null}
      {/* Os campos não têm `name`: nada iria para o endereço da página. */}
      <form onSubmit={send} noValidate className={TWO_COLUMNS}>
        <div className={cn("min-w-0", sending && "opacity-60")}>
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

          {isCalculated(quote) ? (
            <CheckoutDelivery
              form={form}
              locked={sending}
              errors={errors}
              lookup={{
                ...lookup,
                type: (text) => {
                  if (sending) return;
                  lookup.type(text);
                  clearError("postalCode");
                },
              }}
              result={result}
              option={option}
              change={optionChange(form.option, quote, hasDestination)}
              message={message}
              onCity={(city) => {
                edit((now) => changeField(now, "city", city));
                clearError("city");
              }}
              onState={(state) => {
                edit((now) =>
                  settleDestination(changeField(now, "state", state)),
                );
                clearError("state");
              }}
              onLeave={() => {
                if (!lookup.searching) edit(settleDestination);
              }}
              onChoose={(chosen) => {
                edit((now) => ({ ...now, option: chosen }));
                clearError("option");
              }}
            />
          ) : null}

          {needsAddress(addressed) ? (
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
              {needsDocument(addressed) ? (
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
            // Com os dados mudados, "tente de novo sem mudar" não ajuda mais.
            failure={
              failure === UNCERTAIN_ORDER && doubt && !repeated ? null : failure
            }
            doubt={doubt}
            unlike={unlike}
          />
        </div>
      </form>
    </>
  );
}
