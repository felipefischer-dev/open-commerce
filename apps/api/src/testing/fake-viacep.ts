import { createServer } from "node:http";

export interface FakeViaCep {
  url: string;
  /** CEPs pedidos, na ordem. */
  requests: string[];
  /** Resposta por CEP; sem ela, o CEP não existe. */
  answers: Map<string, { status?: number; body: string }>;
  stop(): Promise<void>;
}

/** ViaCEP de mentira, no mesmo endereço `/ws/<cep>/json/`. */
export async function startFakeViaCep(): Promise<FakeViaCep> {
  const requests: string[] = [];
  const answers: FakeViaCep["answers"] = new Map();
  const server = createServer((request, response) => {
    const cep = /^\/ws\/(\d{8})\/json\/$/.exec(request.url ?? "")?.[1] ?? "";
    requests.push(cep);
    const answer = answers.get(cep) ?? { body: '{"erro":"true"}' };
    response.writeHead(answer.status ?? 200).end(answer.body);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O ViaCEP de teste não abriu uma porta");
  }
  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    answers,
    async stop() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
