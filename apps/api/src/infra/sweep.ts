import { OrdersService } from "../services/orders/orders.service.js";
import { PaymentsService } from "../services/payments/payments.service.js";
import { failureReason } from "../utils/errors.js";

/**
 * Os pagamentos vêm antes: um pedido só vence depois de consultado. A falha de
 * um passo não impede o outro.
 */
export async function sweepAll(now = new Date()): Promise<void> {
  const steps = [
    { name: "pagamentos", run: PaymentsService.sweep },
    { name: "pedidos", run: OrdersService.sweep },
  ];
  for (const { name, run } of steps) {
    try {
      await run(now);
    } catch (error) {
      console.error(`Falha na varredura de ${name}: ${failureReason(error)}`);
    }
  }
}
