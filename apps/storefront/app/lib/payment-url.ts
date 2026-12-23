const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Só https leva a pessoa para fora da loja; http, só na própria máquina. */
export function isPaymentUrl(url: string | null): url is string {
  if (url === null || !URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return (
    protocol === "https:" || (protocol === "http:" && LOOPBACK.has(hostname))
  );
}
