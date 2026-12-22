import { createServer, type IncomingMessage } from "node:http";

export interface FakeS3 {
  url: string;
  /** Conteúdo por "bucket/chave". */
  objects: Map<string, Buffer>;
  /** Recusa os pedidos para os quais a função devolver true. `null` desliga. */
  failWhen(match: ((method: string, path: string) => boolean) | null): void;
  stop(): Promise<void>;
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function errorXml(code: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${code}</Message></Error>`;
}

/** S3 em memória para os testes: PUT, GET e DELETE no estilo /bucket/chave. */
export async function startFakeS3(port = 0): Promise<FakeS3> {
  const objects = new Map<string, Buffer>();
  let shouldFail: ((method: string, path: string) => boolean) | null = null;

  const server = createServer(async (request, response) => {
    const method = request.method ?? "";
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const path = decodeURIComponent(pathname).slice(1);
    const body = await readBody(request);

    function sendError(status: number, code: string): void {
      response.writeHead(status, { "content-type": "application/xml" });
      response.end(errorXml(code));
    }

    if (shouldFail?.(method, path)) {
      // 403 não entra nas novas tentativas do SDK, então o teste não espera.
      sendError(403, "AccessDenied");
    } else if (method === "PUT") {
      objects.set(path, body);
      response.writeHead(200, { etag: '"fake"' }).end();
    } else if (method === "GET") {
      const object = objects.get(path);
      if (object) response.writeHead(200).end(object);
      else sendError(404, "NoSuchKey");
    } else if (method === "DELETE") {
      objects.delete(path);
      response.writeHead(204).end();
    } else {
      sendError(405, "MethodNotAllowed");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O S3 de teste não abriu uma porta");
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    objects,
    failWhen(match) {
      shouldFail = match;
    },
    async stop() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
