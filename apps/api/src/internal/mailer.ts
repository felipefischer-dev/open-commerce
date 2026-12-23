import { isValidEmail } from "@open-commerce/shared";
import { createTransport } from "nodemailer";
import type { MailConfig } from "../infra/env.js";
import { httpError } from "../utils/errors.js";

export interface MailMessage {
  /** Nome que aparece como remetente; o endereço é o da configuração. */
  senderName: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

const TIMEOUT_MS = 10_000;

/** Uma quebra de linha em cabeçalho abriria espaço para outro cabeçalho. */
export function toSingleLine(text: string): string {
  return text.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
}

/** Uma conexão por e-mail: a loja manda poucos. */
export function createMailer(
  config: Omit<MailConfig, "storeUrl">,
): (message: MailMessage) => Promise<void> {
  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.implicitTls,
    requireTLS: config.requireStartTls,
    // Na própria máquina, o certificado costuma ser autoassinado e o STARTTLS
    // oferecido pelo servidor falharia sem proteger nada.
    ignoreTLS: !config.implicitTls && !config.requireStartTls,
    auth: config.auth
      ? { user: config.auth.user, pass: config.auth.password }
      : undefined,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
    dnsTimeout: TIMEOUT_MS,
    // O conteúdo vem de fora: nunca vira caminho de arquivo nem endereço.
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  return async function send({ senderName, to, subject, text, html }) {
    // O nodemailer aceita vírgula e espaço no endereço.
    if (!isValidEmail(to)) throw httpError(400, "Endereço de e-mail inválido.");
    await transport.sendMail({
      // Como objeto, o endereço não é interpretado como uma lista.
      from: { name: toSingleLine(senderName), address: config.from },
      to: { name: "", address: to },
      subject: toSingleLine(subject),
      text,
      html,
    });
  };
}
