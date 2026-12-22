import { mock } from "node:test";
import mongoose from "mongoose";

/**
 * Roda `action` imediatamente antes de o próximo `operation` chegar ao banco,
 * para encaixar outra gravação entre a leitura e a escrita de um pedido.
 * Só a primeira ocorrência dispara, então `action` pode usar a mesma operação.
 */
export function interleaveBefore(
  operation: string,
  action: () => Promise<void>,
): { ran(): boolean; restore(): void } {
  const { exec } = mongoose.Query.prototype;
  let ran = false;

  const patched = mock.method(
    mongoose.Query.prototype,
    "exec",
    async function (this: mongoose.Query<unknown, unknown>) {
      if (!ran && "op" in this && this.op === operation) {
        ran = true;
        await action();
      }
      return exec.call(this);
    },
  );

  return { ran: () => ran, restore: () => patched.mock.restore() };
}
