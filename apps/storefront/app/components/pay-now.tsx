import { useEffect, useRef, useState } from "react";
import { askPayment } from "@/lib/checkout-client";
import { isPaymentUrl } from "@/lib/payment-url";
import { ShopperError } from "@/lib/shopper-error";

/** Abre a página do Mercado Pago. O erro aparece junto do botão. */
export function PayNow({
  token,
  paymentUrl,
  onRefused,
}: {
  token: string;
  paymentUrl: string | null;
  /** O pedido não espera mais pagamento: a tela precisa ler de novo. */
  onRefused: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);

  useEffect(() => {
    // Quem volta pode achar a página como estava, com o botão travado.
    const unlock = () => {
      current.current = null;
      setOpening(false);
    };
    window.addEventListener("pageshow", unlock);
    return () => {
      window.removeEventListener("pageshow", unlock);
      current.current?.abort();
    };
  }, []);

  async function pay(): Promise<void> {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setOpening(true);
    setError(null);
    try {
      const { paymentUrl: url } = await askPayment(token, controller.signal);
      if (controller.signal.aborted) return;
      if (!isPaymentUrl(url)) throw new ShopperError(502);
      // Continua travado até a página trocar.
      window.location.assign(url);
    } catch (failure) {
      if (controller.signal.aborted) return;
      const { status, message } =
        failure instanceof ShopperError ? failure : new ShopperError(0);
      current.current = null;
      setOpening(false);
      setError(message);
      if (status === 409) onRefused();
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void pay()}
        aria-disabled={opening}
        className="needs-js btn min-h-14 w-full cursor-pointer text-[1.0625rem] sm:w-auto sm:min-w-72"
      >
        {opening ? "Abrindo o pagamento…" : "Pagar agora"}
      </button>
      <noscript>
        {isPaymentUrl(paymentUrl) ? (
          <a href={paymentUrl} className="btn min-h-14">
            Pagar agora
          </a>
        ) : (
          <p>Para pagar pelo site, ative o JavaScript do navegador.</p>
        )}
      </noscript>
      <p role="alert" className="mt-3 font-semibold empty:hidden">
        {error}
      </p>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">
        O pagamento abre no Mercado Pago, com Pix ou cartão.
      </p>
    </div>
  );
}
