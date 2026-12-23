import { createServer } from "node:http";

export interface FakeMelhorEnvio {
  url: string;
  /** Corpos recebidos, na ordem. */
  requests: { headers: Record<string, unknown>; body: unknown }[];
  /** Serviços devolvidos ou, com um número, a falha. */
  answer: object[] | number;
  /** Segura as respostas até a promessa resolver. */
  hold: Promise<void> | null;
  reset(): void;
  stop(): Promise<void>;
}

export function freightService(changes: object = {}) {
  return {
    id: 1,
    name: "PAC",
    price: "27.48",
    delivery_time: 7,
    company: { name: "Correios" },
    ...changes,
  };
}

/** Melhor Envio de mentira: um PAC de R$ 27,48 até o teste trocar. */
export async function startFakeMelhorEnvio(): Promise<FakeMelhorEnvio> {
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    fake.requests.push({ headers: request.headers, body });
    const { answer } = fake;
    await fake.hold;
    const failed = typeof answer === "number";
    response
      .writeHead(failed ? answer : 200, { "content-type": "application/json" })
      .end(JSON.stringify(failed ? {} : answer));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  // Um teste que quebra no começo não fica preso por causa deste servidor.
  server.unref();
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O Melhor Envio de teste não abriu uma porta");
  }
  const fake: FakeMelhorEnvio = {
    url: `http://127.0.0.1:${address.port}`,
    requests: [],
    answer: [freightService()],
    hold: null,
    reset() {
      fake.requests.length = 0;
      fake.answer = [freightService()];
      fake.hold = null;
    },
    async stop() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
  return fake;
}
