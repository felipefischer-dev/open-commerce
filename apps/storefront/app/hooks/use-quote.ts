import { useEffect, useState } from "react";
import { askQuote } from "@/lib/checkout-client";
import { createQuoter, NO_QUOTE, type QuoteState } from "@/lib/quoter";
import type { QuoteInput } from "@/lib/types";

export interface QuoteResult extends QuoteState {
  retry: () => void;
}

/** Orçamento que acompanha o que foi pedido. Null: nada a orçar ainda. */
export function useQuote(input: QuoteInput | null): QuoteResult {
  const [state, setState] = useState(NO_QUOTE);
  const [quoter] = useState(() => createQuoter(askQuote, setState));
  // Texto: o objeto é novo a cada desenho, mesmo com o conteúdo igual.
  const wanted = input && JSON.stringify(input);

  useEffect(() => {
    if (wanted) quoter.request(JSON.parse(wanted) as QuoteInput);
    return quoter.cancel;
  }, [quoter, wanted]);

  return { ...state, retry: quoter.retry };
}
