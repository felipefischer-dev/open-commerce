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

export interface FakeMercadoPago {
  url: string;
  requests: FakeRequest[];
  /** Resposta de todos os próximos pedidos. */
  reply(reply: FakeReply): void;
  stop(): Promise<void>;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

/** Mercado Pago de teste: guarda os pedidos e devolve a resposta combinada. */
export async function startFakeMercadoPago(): Promise<FakeMercadoPago> {
  const requests: FakeRequest[] = [];
  let next: FakeReply = { status: 500, body: "sem resposta combinada" };

  const server = createServer(async (request, response) => {
    requests.push({
      method: request.method ?? "",
      url: request.url ?? "",
      headers: request.headers,
      body: await readBody(request),
    });
    const { status = 200, headers, body, hang, onHang, raw } = next;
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
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O Mercado Pago de teste não abriu uma porta");
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    reply(reply) {
      next = reply;
    },
    async stop() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
