import { createServer, type Socket } from "node:net";

export interface FakeEmail {
  to: string;
  /** Mensagem como chegou, com os cabeçalhos. */
  raw: string;
  subject: string;
  from: string;
  text: string;
  html: string;
}

export interface FakeSmtp {
  port: number;
  emails: FakeEmail[];
  /** Comandos recebidos, na ordem. */
  commands: string[];
  /** Recusa o destinatário. */
  refuse: boolean;
  /** Anuncia o STARTTLS, que depois falha como um certificado não aceito. */
  offerStartTls: boolean;
  /** Chamado a cada e-mail aceito. */
  onEmail: (() => void) | null;
  reset(): void;
  stop(): Promise<void>;
}

/** `=C3=A9` e base64, os dois formatos que o nodemailer escolhe. */
function decodeBody(part: string): string {
  const [head = "", ...rest] = part.split("\r\n\r\n");
  const body = rest.join("\r\n\r\n");
  if (/transfer-encoding: base64/i.test(head)) {
    return Buffer.from(body, "base64").toString("utf8");
  }
  if (!/quoted-printable/i.test(head)) return body;
  const bytes = body
    .replace(/=\r\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_match, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    );
  return Buffer.from(bytes, "latin1").toString("utf8");
}

function decodeHeader(raw: string, name: string): string {
  const [head = ""] = raw.split("\r\n\r\n");
  const unfolded = head.replace(/\r\n[ \t]+/g, " ");
  const value =
    new RegExp(`^${name}: (.*)$`, "im").exec(unfolded)?.[1]?.trim() ?? "";
  return value
    .replace(/\?= =\?/g, "?==?")
    .replace(
      /=\?utf-8\?([qb])\?(.*?)\?=/gi,
      (_match, type: string, text: string) =>
        type.toLowerCase() === "b"
          ? Buffer.from(text, "base64").toString("utf8")
          : Buffer.from(
              text
                .replace(/_/g, " ")
                .replace(/=([0-9A-F]{2})/g, (_hex, code: string) =>
                  String.fromCharCode(Number.parseInt(code, 16)),
                ),
              "latin1",
            ).toString("utf8"),
    );
}

function parseEmail(to: string, raw: string): FakeEmail {
  const boundary = /boundary="([^"]+)"/.exec(raw)?.[1] ?? "";
  const parts = raw.split(`--${boundary}`).slice(1);
  const find = (type: string) =>
    decodeBody(
      (parts.find((part) => part.includes(`Content-Type: ${type}`)) ?? "")
        // A primeira quebra é a do separador.
        .replace(/^\r\n/, ""),
    ).replace(/\r\n/g, "\n");
  return {
    to,
    raw,
    subject: decodeHeader(raw, "subject"),
    from: decodeHeader(raw, "from"),
    text: find("text/plain"),
    html: find("text/html"),
  };
}

/** Servidor SMTP mínimo, sem TLS nem senha. */
export async function startFakeSmtp(): Promise<FakeSmtp> {
  const sockets = new Set<Socket>();

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    let buffer = "";
    let to = "";
    let inData = false;
    socket.write("220 teste\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      while (true) {
        const end = buffer.indexOf(inData ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + (inData ? 5 : 2));
        if (inData) {
          inData = false;
          fake.emails.push(parseEmail(to, line));
          fake.onEmail?.();
          socket.write("250 aceito\r\n");
          continue;
        }
        fake.commands.push(line);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "RCPT") {
          to = /<(.*?)>/.exec(line)?.[1] ?? "";
          socket.write(fake.refuse ? `550 recusado ${to}\r\n` : "250 ok\r\n");
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 pode mandar\r\n");
        } else if (command === "EHLO" && fake.offerStartTls) {
          socket.write("250-teste\r\n250 STARTTLS\r\n");
        } else if (command === "STAR") {
          socket.write("502 sem TLS\r\n");
        } else if (command === "QUIT") {
          socket.end("221 tchau\r\n");
        } else {
          socket.write("250 ok\r\n");
        }
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  // Um teste que quebra no começo não fica preso por causa deste servidor.
  server.unref();
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("O SMTP de teste não abriu uma porta");
  }

  const fake: FakeSmtp = {
    port: address.port,
    emails: [],
    commands: [],
    refuse: false,
    offerStartTls: false,
    onEmail: null,
    reset() {
      fake.emails.length = 0;
      fake.commands.length = 0;
      fake.refuse = false;
      fake.offerStartTls = false;
      fake.onEmail = null;
    },
    async stop() {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
  return fake;
}
