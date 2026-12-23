import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
} from "node:http";

export interface FakeRequest {
  method: string;
  /** Caminho com a query, como chegou. */
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface FakeReply {
  status?: number;
  headers?: Record<string, string>;
  /** Texto vai como está; o resto vira JSON. */
  body: unknown;
  /** "headers" não responde nada; "body" responde e para no meio do corpo. */
  hang?: "headers" | "body";
  /** Vai direto para a conexão, sem virar uma resposta HTTP válida. */
  raw?: string;
  /** Avisa que o pedido chegou e ficou sem o resto da resposta. */
  onHang?: () => void;
}

/** Pagamento no formato do Mercado Pago, com os valores em reais. */
export interface FakePayment {
  id: number;
  external_reference: string | null;
  status: string;
  transaction_amount: number;
  transaction_amount_refunded: number;
  payment_type_id: string;
  payment_method_id: string;
  currency_id: string;
}

export interface FakeMercadoPago {
  url: string;
  requests: FakeRequest[];
  /** Resposta de todos os próximos pedidos. Sem ela, vale o estado abaixo. */
  reply(reply: FakeReply): void;
  payments: Map<string, FakePayment>;
  /** Devoluções feitas de verdade, por chave de idempotência. */
  refunds: Map<string, string>;
  /** Aceita a devolução sem concluir: o pagamento continua aprovado. */
  refundsInProcess: boolean;
  /** Alguém paga um pedido. */
  pay(
    reference: string,
    cents: number,
    changes?: Partial<FakePayment>,
  ): FakePayment;
  /**
   * Fica no meio de cada pedido até ser trocado: recusa, atrasa ou perde a
   * resposta. `answer` faz o que o pedido manda e devolve a resposta certa.
   */
  intercept(
    handler:
      | ((
          request: FakeRequest,
          answer: () => FakeReply,
        ) => FakeReply | Promise<FakeReply>)
      | null,
  ): void;
  reset(): void;
  stop(): Promise<void>;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Mercado Pago de teste: guarda os pedidos e devolve a resposta combinada ou a
 * do estado, com páginas, pagamentos, busca e devoluções.
 */
export async function startFakeMercadoPago(): Promise<FakeMercadoPago> {
  const requests: FakeRequest[] = [];
  let next: FakeReply | null = null;
  let interceptor: Parameters<FakeMercadoPago["intercept"]>[0] = null;
  const payments: FakeMercadoPago["payments"] = new Map();
  const refunds: FakeMercadoPago["refunds"] = new Map();
  let pages = 0;
  let lastPayment = 1000;

  function refund(id: string, key: string): FakeReply {
    const payment = payments.get(id);
    if (!payment) return { status: 404, body: {} };
    if (refunds.get(key) !== id) {
      if (payment.status !== "approved") {
        return { status: 400, body: { message: "não pode ser devolvido" } };
      }
      refunds.set(key, id);
      if (fake.refundsInProcess) {
        return { status: 201, body: { id: 1, status: "in_process" } };
      }
      payment.status = "refunded";
      payment.transaction_amount_refunded = payment.transaction_amount;
    }
    return { status: 201, body: { id: 1, status: "approved" } };
  }

  function answer({ method, url, headers }: FakeRequest): FakeReply {
    const { pathname, searchParams } = new URL(url, "http://localhost");
    if (method === "POST" && pathname === "/checkout/preferences") {
      pages += 1;
      return {
        status: 201,
        body: {
          id: `pagina-${pages}`,
          init_point: `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=${pages}`,
        },
      };
    }
    if (method === "GET" && pathname === "/v1/payments/search") {
      const reference = searchParams.get("external_reference");
      const results = [...payments.values()].filter(
        ({ external_reference }) => external_reference === reference,
      );
      return { body: { results, paging: { total: results.length } } };
    }
    const [, id = "", action] =
      /^\/v1\/payments\/(\d+)(\/refunds)?$/.exec(pathname) ?? [];
    if (method === "POST" && action) {
      return refund(id, String(headers["x-idempotency-key"]));
    }
    const payment = payments.get(id);
    return payment ? { body: payment } : { status: 404, body: {} };
  }

  const server = createServer(async (request, response) => {
    const received: FakeRequest = {
      method: request.method ?? "",
      url: request.url ?? "",
      headers: request.headers,
      body: await readBody(request),
    };
    requests.push(received);
    const reply =
      next ??
      (await interceptor?.(received, () => answer(received))) ??
      answer(received);
    const { status = 200, headers, body, hang, onHang, raw } = reply;
    if (raw !== undefined) {
      request.socket.end(raw);
      return;
    }
    if (hang === "headers") {
      onHang?.();
      return;
    }

    const text = typeof body === "string" ? body : JSON.stringify(body);
    response.writeHead(status, {
      "content-type": "application/json",
      ...headers,
    });
    if (hang === "body") response.write(text.slice(0, 1), () => onHang?.());
    else response.end(text);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  // Um teste que quebra no começo não fica preso por causa deste servidor.
  server.unref();
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O Mercado Pago de teste não abriu uma porta");
  }

  const fake: FakeMercadoPago = {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    reply(reply) {
      next = reply;
    },
    payments,
    refunds,
    refundsInProcess: false,
    pay(reference, cents, changes = {}) {
      lastPayment += 1;
      const payment: FakePayment = {
        id: lastPayment,
        external_reference: reference,
        status: "approved",
        transaction_amount: cents / 100,
        transaction_amount_refunded: 0,
        payment_type_id: "bank_transfer",
        payment_method_id: "pix",
        currency_id: "BRL",
        ...changes,
      };
      payments.set(String(payment.id), payment);
      return payment;
    },
    intercept(handler) {
      interceptor = handler;
    },
    reset() {
      next = null;
      interceptor = null;
      fake.refundsInProcess = false;
      requests.length = 0;
      payments.clear();
      refunds.clear();
    },
    async stop() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
  return fake;
}
