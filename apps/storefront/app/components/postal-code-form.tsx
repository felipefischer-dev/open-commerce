import {
  BRAZILIAN_STATES,
  formatPostalCode,
  isValidPostalCode,
  normalizePostalCode,
} from "@open-commerce/shared";
import {
  type Ref,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  setDestination,
  typedCityCode,
  useDestination,
} from "@/hooks/use-destination";
import { askAddress } from "@/lib/checkout-client";
import { sameDestination } from "@/lib/quote-checks";
import {
  CITY_MAX_LENGTH,
  INVALID_POSTAL_CODE,
  parseDestination,
} from "@/lib/quote-input";
import { ShopperError } from "@/lib/shopper-error";

const LABEL = "mb-1.5 block text-[0.9375rem] font-semibold";
const NO_CITY = "Informe a cidade e o estado.";

/** Guarda o destino. Se a busca do CEP falhar, a pessoa informa a cidade. */
export function PostalCodeForm({
  current = true,
  onReady,
  onRepeat,
}: {
  /** A entrega para o CEP guardado já está na tela: repetir é corrigir. */
  current?: boolean;
  onReady?: () => void;
  /** O destino pedido é o que já valia: só um novo cálculo muda algo. */
  onRepeat?: () => void;
}) {
  const destination = useDestination();
  /** Null: vale o CEP já guardado. */
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [manual, setManual] = useState(false);
  const search = useRef<AbortController | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLSelectElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const errorId = `${id}-erro`;
  const code = typed ?? formatPostalCode(destination?.postalCode ?? "");

  useEffect(() => () => search.current?.abort(), []);

  function type(text: string): void {
    search.current?.abort();
    setSearching(false);
    setTyped(text);
    setError(null);
    setManual(false);
  }

  function finish(city: string, state: string, postalCode: string): boolean {
    const found = parseDestination({ postalCode, city, state });
    if (!found) return false;
    setDestination(found);
    typedCityCode.write(manual ? postalCode : "");
    setTyped(null);
    setManual(false);
    setError(null);
    onReady?.();
    if (sameDestination(found, destination)) onRepeat?.();
    return true;
  }

  /**
   * O CEP que ninguém achou não pode deixar o preço do anterior na tela. Se é o
   * mesmo, a cidade digitada antes volta para ser corrigida.
   */
  function askCity(message: string, postalCode: string): void {
    flushSync(() => {
      setTyped(code);
      if (destination?.postalCode !== postalCode) setDestination(null);
      setError(`${message} ${NO_CITY}`);
      setManual(true);
    });
    cityRef.current?.focus();
  }

  async function lookUp(postalCode: string): Promise<void> {
    const controller = new AbortController();
    search.current = controller;
    setSearching(true);
    setError(null);
    try {
      const { city, state } = await askAddress(postalCode, controller.signal);
      if (controller.signal.aborted) return;
      setSearching(false);
      if (!finish(city, state, postalCode)) {
        askCity("CEP não encontrado.", postalCode);
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      setSearching(false);
      const { status, message } =
        failure instanceof ShopperError ? failure : new ShopperError(0);
      askCity(
        status === 404
          ? "CEP não encontrado. Confira os números."
          : "Não deu para buscar o CEP.",
        postalCode,
      );
      if (status === 429) setError(message);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (searching) return;
    const postalCode = normalizePostalCode(code);
    if (!isValidPostalCode(postalCode)) {
      setError(INVALID_POSTAL_CODE);
      codeRef.current?.focus();
      return;
    }
    if (manual) {
      const city = cityRef.current?.value ?? "";
      const state = stateRef.current?.value ?? "";
      if (!flushSync(() => finish(city, state, postalCode))) {
        setError(NO_CITY);
        (city.trim() === "" ? cityRef : stateRef).current?.focus();
        return;
      }
      // Os campos somem. O botão não abre o teclado do celular; o CEP abriria.
      submitRef.current?.focus();
      return;
    }
    if (
      destination?.postalCode === postalCode &&
      !(current && typedCityCode.read() === postalCode)
    ) {
      setTyped(null);
      setError(null);
      onReady?.();
      onRepeat?.();
      return;
    }
    void lookUp(postalCode);
  }

  return (
    // Sem `name` nos campos: um envio antes de o JavaScript carregar não leva o
    // CEP para o endereço da página.
    <form onSubmit={submit} noValidate className="needs-js">
      <label htmlFor={`${id}-cep`} className={LABEL}>
        CEP de entrega
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          ref={codeRef}
          id={`${id}-cep`}
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={10}
          value={code}
          onChange={(event) => type(event.target.value)}
          // O erro só sai ao enviar: aqui, ele empurraria a página embaixo do
          // dedo, e o toque cairia fora do botão de comprar.
          onBlur={() => {
            const digits = normalizePostalCode(code);
            if (isValidPostalCode(digits)) setTyped(formatPostalCode(digits));
          }}
          aria-invalid={error !== null && !manual}
          aria-describedby={error ? errorId : undefined}
          className="field w-auto min-w-0 flex-[1_1_7rem]"
        />
        {manual ? null : <Submit ref={submitRef} searching={searching} />}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-[0.9375rem]">
          {error}
        </p>
      ) : null}
      {manual ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
          <div>
            <label htmlFor={`${id}-cidade`} className={LABEL}>
              Cidade
            </label>
            <input
              ref={cityRef}
              id={`${id}-cidade`}
              type="text"
              autoComplete="address-level2"
              maxLength={CITY_MAX_LENGTH}
              defaultValue={destination?.city}
              aria-describedby={error ? errorId : undefined}
              className="field"
            />
          </div>
          <div>
            <label htmlFor={`${id}-estado`} className={LABEL}>
              Estado
            </label>
            <select
              ref={stateRef}
              id={`${id}-estado`}
              autoComplete="address-level1"
              defaultValue={destination?.state ?? ""}
              aria-describedby={error ? errorId : undefined}
              className="field"
            >
              <option value="" disabled>
                UF
              </option>
              {BRAZILIAN_STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </div>
          <div className="col-span-2 flex">
            <Submit searching={false} />
          </div>
        </div>
      ) : null}
    </form>
  );
}

function Submit({
  ref,
  searching,
}: {
  ref?: Ref<HTMLButtonElement>;
  searching: boolean;
}) {
  return (
    <button
      ref={ref}
      type="submit"
      aria-disabled={searching}
      className="btn-quiet flex-[1_0_auto] cursor-pointer px-5"
    >
      {searching ? "Buscando o CEP…" : "Calcular entrega"}
    </button>
  );
}
