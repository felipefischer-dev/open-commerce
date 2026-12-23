import { ProductStatus } from "@open-commerce/shared";
import { hasNoDelivery } from "@/lib/delivery-form";
import type {
  DeliverySettings,
  Integrations,
  ProductSummary,
  Store,
} from "@/lib/types";

/** Os avisos sobre o que depende do servidor, para dizer igual em toda tela. */
export const FREIGHT_OFF =
  "A transportadora não aparece para quem compra até o Melhor Envio ser configurado no servidor.";
export const FREIGHT_SANDBOX =
  "Os preços são do ambiente de testes do Melhor Envio. Use o token de produção antes de vender.";
const PAYMENTS_ON = "Quem compra paga com Pix ou cartão.";
const PAYMENTS_OFF =
  "Falta configurar no servidor. Sem ele, a loja mostra os produtos, mas não fecha pedidos.";
const EMAILS_ON =
  "Quem compra recebe as novidades do pedido, e a loja recebe o aviso de pedido novo.";
const EMAILS_OFF =
  "Falta configurar no servidor. Sem e-mails, quem compra acompanha pela página do pedido, e você confere os pedidos novos aqui.";
const STORE_EMAIL_MISSING =
  "A loja está sem e-mail, e por isso não recebe o aviso de pedido novo.";

const GUIDE =
  "https://github.com/felipefischer-dev/open-commerce/blob/main/docs/instalacao.md";

export type SetupState = "done" | "missing" | "loading" | "failed";

export interface SetupLink {
  label: string;
  /** Rota do painel, ou endereço completo do guia. */
  to: string;
}

export interface SetupItem {
  id: "product" | "delivery" | "payments" | "emails";
  title: string;
  state: SetupState;
  text: string;
  link: SetupLink | null;
  optional: boolean;
}

/** O que se sabe de uma leitura. */
export interface Reading<T> {
  data: T | undefined;
  failed: boolean;
}

export interface SetupReadings {
  products: Reading<ProductSummary[]>;
  delivery: Reading<DeliverySettings>;
  store: Reading<Store>;
  integrations: Reading<Integrations>;
}

/** Depois de uma falha, a leitura antiga não prova mais nada. */
function known<T>({ data, failed }: Reading<T>): T | undefined {
  return failed ? undefined : data;
}

function unknownState(...readings: Reading<unknown>[]): SetupState {
  return readings.some(({ failed }) => failed) ? "failed" : "loading";
}

function unknownText(state: SetupState): string {
  return state === "failed" ? "Não foi possível conferir." : "Conferindo…";
}

/** O que uma conferência descobriu, ou `null` sem ter como saber. */
type Finding = Pick<SetupItem, "text" | "link"> & { done: boolean };

function toItem(
  base: Pick<SetupItem, "id" | "title" | "optional">,
  finding: Finding | null,
  readings: Reading<unknown>[],
): SetupItem {
  if (finding === null) {
    const state = unknownState(...readings);
    return { ...base, state, text: unknownText(state), link: null };
  }
  const { done, text, link } = finding;
  return { ...base, state: done ? "done" : "missing", text, link };
}

function canBeBought({ status, totalStock }: ProductSummary): boolean {
  return (
    status === ProductStatus.PUBLISHED &&
    (totalStock === null || totalStock > 0)
  );
}

function checkProduct({ products }: SetupReadings): Finding | null {
  const list = known(products);
  if (!list) return null;
  if (list.some(canBeBought)) {
    return {
      done: true,
      text: "Há produto publicado e disponível na loja.",
      link: null,
    };
  }
  return {
    done: false,
    text:
      list.length === 0
        ? "Cadastre o primeiro produto e publique."
        : "Publique um produto com estoque ou feito sob encomenda.",
    link:
      list.length === 0
        ? { label: "Cadastrar produto", to: "/produtos/novo" }
        : { label: "Ver produtos", to: "/produtos" },
  };
}

function checkDelivery(readings: SetupReadings): Finding | null {
  const settings = known(readings.delivery);
  if (!settings) return null;
  const store = known(readings.store);
  const config = known(readings.integrations);
  // Sem saber algo, só há resposta se ela for a mesma nos dois casos.
  const missingWhatsapp = store ? store.whatsapp === "" : undefined;
  const others = { ...settings, carrier: { enabled: false } };
  if (!hasNoDelivery(others, missingWhatsapp ?? true, false)) {
    return {
      done: true,
      text: "Há uma forma de entrega que aparece para quem compra.",
      link: null,
    };
  }

  const { carrier, courierArranged } = settings;
  if (carrier.enabled && !config) return null;
  if (carrier.enabled && config?.freight && !config.freightSandbox) {
    return {
      done: true,
      text: "A transportadora só aparece para produtos com peso e medidas da embalagem.",
      link: { label: "Conferir os produtos", to: "/produtos" },
    };
  }
  if (!hasNoDelivery(others, missingWhatsapp ?? false, false)) return null;
  if (carrier.enabled && config?.freightSandbox) {
    return {
      done: false,
      text: FREIGHT_SANDBOX,
      link: {
        label: "Abrir o guia de instalação",
        to: `${GUIDE}#melhor-envio`,
      },
    };
  }
  if (courierArranged.enabled) {
    return {
      done: false,
      text: "A entrega combinada só aparece quando a loja tem WhatsApp.",
      link: { label: "Informar o WhatsApp", to: "/loja" },
    };
  }
  return {
    done: false,
    text: carrier.enabled
      ? `${FREIGHT_OFF} Enquanto isso, ligue outra entrega.`
      : "Ligue a retirada, o motoboy, a entrega combinada ou a transportadora.",
    link: { label: "Configurar entregas", to: "/entregas" },
  };
}

function checkPayments({ integrations }: SetupReadings): Finding | null {
  const config = known(integrations);
  if (!config) return null;
  return config.payments
    ? { done: true, text: PAYMENTS_ON, link: null }
    : {
        done: false,
        text: PAYMENTS_OFF,
        link: {
          label: "Abrir o guia de instalação",
          to: `${GUIDE}#mercado-pago`,
        },
      };
}

function checkEmails(readings: SetupReadings): Finding | null {
  const config = known(readings.integrations);
  const store = known(readings.store);
  if (config?.email === false) {
    return {
      done: false,
      text: EMAILS_OFF,
      link: { label: "Abrir o guia de instalação", to: `${GUIDE}#e-mails` },
    };
  }
  if (store?.email === "") {
    return {
      done: false,
      text: STORE_EMAIL_MISSING,
      link: { label: "Informar o e-mail", to: "/loja" },
    };
  }
  return config && store ? { done: true, text: EMAILS_ON, link: null } : null;
}

/** O que falta para vender pelo site, na ordem em que se resolve. */
export function setupChecklist(readings: SetupReadings): SetupItem[] {
  const { products, delivery, store, integrations } = readings;
  return [
    toItem(
      { id: "product", title: "Um produto à venda", optional: false },
      checkProduct(readings),
      [products],
    ),
    toItem(
      { id: "delivery", title: "Uma forma de entrega", optional: false },
      checkDelivery(readings),
      [delivery, store, integrations],
    ),
    toItem(
      { id: "payments", title: "Mercado Pago", optional: false },
      checkPayments(readings),
      [integrations],
    ),
    toItem(
      { id: "emails", title: "E-mails do pedido", optional: true },
      checkEmails(readings),
      [integrations, store],
    ),
  ];
}

export function isReady(items: readonly SetupItem[]): boolean {
  return items.every(({ optional, state }) => optional || state === "done");
}

/** Uma frase com o resultado, sem contar o que é opcional. */
export function setupSummary(items: readonly SetupItem[]): string {
  if (isReady(items)) return "Sua loja está pronta para vender.";
  const required = items.filter(({ optional }) => !optional);
  const count = (state: SetupState) =>
    required.filter((item) => item.state === state).length;
  if (count("loading") > 0) return "Conferindo a sua loja…";
  const missing = count("missing");
  const failed = count("failed");
  if (missing === 0) {
    return failed === 1
      ? "Não deu para conferir 1 item."
      : `Não deu para conferir ${failed} itens.`;
  }
  const text = missing === 1 ? "Falta 1 item" : `Faltam ${missing} itens`;
  return failed === 0
    ? `${text} de ${required.length}.`
    : `${text}, e não deu para conferir ${failed}.`;
}
