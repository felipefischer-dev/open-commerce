import {
  BRAZILIAN_STATES,
  DeliveryMethod,
  formatPostalCode,
  isValidPostalCode,
  normalizePostalCode,
} from "@open-commerce/shared";
import { useRef } from "react";
import { NoDelivery, Retry } from "@/components/delivery-estimate";
import { Field, FieldNote, fieldId, fieldProps } from "@/components/field";
import type { AddressLookup } from "@/hooks/use-address-lookup";
import type { QuoteResult } from "@/hooks/use-quote";
import type { CheckoutErrors, CheckoutForm } from "@/lib/checkout-form";
import {
  deliveryDeadline,
  deliveryName,
  deliveryPrice,
} from "@/lib/delivery-texts";
import { CITY_MAX_LENGTH } from "@/lib/quote-input";
import type { DeliveryOption } from "@/lib/types";

function isComplete({ postalCode }: CheckoutForm): boolean {
  return isValidPostalCode(normalizePostalCode(postalCode));
}

function Destination({
  form,
  locked,
  errors,
  lookup,
  onCity,
  onState,
  onLeave,
}: {
  form: CheckoutForm;
  locked: boolean;
  errors: CheckoutErrors;
  lookup: AddressLookup;
  onCity: (city: string) => void;
  onState: (state: string) => void;
  onLeave: () => void;
}) {
  const complete = isComplete(form);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-x-3">
      <Field
        field="postalCode"
        label="CEP"
        error={errors.postalCode}
        hint={lookup.searching ? "Buscando o endereço…" : undefined}
        className="col-span-2"
      >
        <input
          {...fieldProps("postalCode", errors.postalCode, locked)}
          readOnly={locked}
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          value={form.postalCode}
          onChange={(event) => lookup.type(event.target.value)}
          onBlur={() => {
            const digits = normalizePostalCode(form.postalCode);
            if (isValidPostalCode(digits))
              lookup.type(formatPostalCode(digits));
          }}
          style={{ maxWidth: "12rem" }}
        />
      </Field>
      <p
        role="status"
        className="col-span-2 mb-3 text-[0.9375rem] font-semibold empty:hidden"
      >
        {lookup.notice}
      </p>
      {complete || errors.city || errors.state ? (
        <>
          <Field field="city" label="Cidade" error={errors.city}>
            <input
              {...fieldProps("city", errors.city, locked)}
              readOnly={locked}
              type="text"
              autoComplete="address-level2"
              maxLength={CITY_MAX_LENGTH}
              value={form.city}
              onChange={(event) => onCity(event.target.value)}
              onBlur={onLeave}
            />
          </Field>
          <Field field="state" label="Estado" error={errors.state}>
            <select
              {...fieldProps("state", errors.state, locked)}
              autoComplete="address-level1"
              value={form.state}
              onChange={(event) => onState(event.target.value)}
            >
              <option value="" disabled>
                UF
              </option>
              {BRAZILIAN_STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </Field>
        </>
      ) : null}
    </div>
  );
}

function Option({
  option,
  productionDays,
  checked,
  first,
  locked,
  onChoose,
}: {
  option: DeliveryOption;
  productionDays: number;
  checked: boolean;
  first: boolean;
  locked: boolean;
  onChoose: () => void;
}) {
  return (
    <label className="grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 border-b px-3.5 py-3.5 last:border-b-0 has-checked:bg-surface">
      <input
        id={first ? fieldId("option") : undefined}
        type="radio"
        name="forma-de-entrega"
        checked={checked}
        aria-disabled={locked}
        onChange={onChoose}
        aria-describedby={`${fieldId("option")}-aviso`}
        className="mt-0.5 size-5 accent-primary"
      />
      <span className="min-w-0 text-[0.9375rem]">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">
          <span className="min-w-0 wrap-anywhere">{deliveryName(option)}</span>
          <span>{deliveryPrice(option)}</span>
        </span>
        <span className="block">
          {deliveryDeadline(option, productionDays)}
        </span>
        {option.description ? (
          <span className="block text-muted-foreground wrap-anywhere">
            {option.description}
          </span>
        ) : null}
        {option.method === DeliveryMethod.COURIER_ARRANGED ? (
          <span className="block">
            O valor da entrega não entra no total: você combina pelo WhatsApp.
          </span>
        ) : null}
      </span>
    </label>
  );
}

/** CEP, cidade e as entregas que atendem. */
export function CheckoutDelivery({
  form,
  locked,
  errors,
  lookup,
  result,
  option,
  change,
  message,
  onCity,
  onState,
  onLeave,
  onChoose,
}: {
  form: CheckoutForm;
  /** O pedido está a caminho: nada muda. */
  locked: boolean;
  errors: CheckoutErrors;
  lookup: AddressLookup;
  result: QuoteResult;
  option: DeliveryOption | null;
  /** O que houve com a entrega escolhida. */
  change: string | null;
  /** Vai para a loja quando nenhuma entrega atende. */
  message: string;
  onCity: (city: string) => void;
  onState: (state: string) => void;
  onLeave: () => void;
  onChoose: (option: DeliveryOption) => void;
}) {
  const { quote, destination, loading, error, retry } = result;
  const title = useRef<HTMLHeadingElement>(null);
  const options = quote?.deliveryOptions ?? [];
  const complete = isComplete(form);
  const busy = loading || lookup.searching;

  function repeat(): void {
    if (locked) return;
    // O botão clicado some: o foco sobe para o título da parte.
    title.current?.focus();
    retry();
  }

  return (
    <section aria-labelledby="entrega" className="mt-8">
      <h2
        ref={title}
        id="entrega"
        tabIndex={-1}
        className="mb-4 title-small outline-none"
      >
        Entrega
      </h2>
      <Destination
        form={form}
        locked={locked}
        errors={errors}
        lookup={lookup}
        onCity={onCity}
        onState={onState}
        onLeave={onLeave}
      />
      <p role="status" className="mb-2 min-h-6 text-[0.9375rem]">
        {busy
          ? "Calculando as entregas…"
          : destination
            ? null
            : `Informe ${complete ? "a cidade e o estado" : "o CEP"} para ver ${options.length > 0 ? "todas " : ""}as entregas.`}
      </p>
      <p role="alert" className="mb-3 font-semibold empty:hidden">
        {busy ? null : change}
      </p>
      {options.length > 0 ? (
        <fieldset aria-busy={busy} className="min-w-0">
          <legend className="mb-1.5 text-[0.9375rem] font-semibold">
            Forma de entrega
          </legend>
          <div className="overflow-hidden rounded-base border border-input">
            {options.map((entry, index) => (
              <Option
                key={entry.id}
                option={entry}
                productionDays={quote?.productionDays ?? 0}
                checked={entry.id === option?.id}
                first={index === 0}
                locked={locked}
                onChoose={() => onChoose(entry)}
              />
            ))}
          </div>
          <FieldNote field="option" error={errors.option} />
        </fieldset>
      ) : null}
      {error && !busy ? (
        <div role="alert">
          <p>{error}</p>
          <Retry onClick={repeat} />
        </div>
      ) : quote?.carrierFailed && !busy ? (
        <div>
          <p>Não deu para calcular o frete da transportadora agora.</p>
          <Retry onClick={repeat} />
        </div>
      ) : quote && destination && options.length === 0 && !busy ? (
        <NoDelivery destination={destination} message={message} />
      ) : null}
    </section>
  );
}
