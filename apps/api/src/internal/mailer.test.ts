import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { type FakeSmtp, startFakeSmtp } from "../testing/fake-smtp.js";
import { createMailer } from "./mailer.js";

const message = {
  senderName: "Oficina",
  to: "ana@example.com",
  subject: "Olá",
  text: "Olá",
  html: "<p>Olá</p>",
};

describe("envio por SMTP", { concurrency: false }, () => {
  let smtp: FakeSmtp;

  before(async () => {
    smtp = await startFakeSmtp();
  });
  beforeEach(() => smtp.reset());
  after(() => smtp.stop());

  function mailer(changes: object = {}) {
    return createMailer({
      host: "127.0.0.1",
      port: smtp.port,
      implicitTls: false,
      requireStartTls: false,
      auth: null,
      from: "pedidos@example.com",
      ...changes,
    });
  }

  test("entrega o texto e o HTML", async () => {
    await mailer()(message);
    const [email] = smtp.emails;
    assert.equal(email?.subject, "Olá");
    assert.equal(email?.text.trim(), "Olá");
    assert.equal(email?.html.trim(), "<p>Olá</p>");
  });

  test("sem o STARTTLS exigido, nem a senha nem a mensagem saem", async () => {
    const send = mailer({
      requireStartTls: true,
      auth: { user: "usuario", password: "SENHA" },
    });
    await assert.rejects(send(message), (error) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, /SENHA/);
      return true;
    });
    assert.deepEqual(smtp.emails, []);
    assert.doesNotMatch(smtp.commands.join("\n"), /AUTH|MAIL/);
  });

  test("na própria máquina, não tenta o STARTTLS oferecido", async () => {
    smtp.offerStartTls = true;
    await mailer()(message);
    assert.equal(smtp.emails.length, 1);
    assert.doesNotMatch(smtp.commands.join("\n"), /STARTTLS/i);
  });

  test("fora dela, usa o STARTTLS oferecido", async () => {
    smtp.offerStartTls = true;
    await assert.rejects(mailer({ requireStartTls: true })(message));
    assert.match(smtp.commands.join("\n"), /STARTTLS/i);
    assert.deepEqual(smtp.emails, []);
  });

  test("um endereço com vírgula não vira dois destinatários", async () => {
    const to = "ana@example.com, outro@example.com";
    await assert.rejects(mailer()({ ...message, to }));
    assert.deepEqual(smtp.emails, []);
  });
});
