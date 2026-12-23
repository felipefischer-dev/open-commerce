import type { ReactNode } from "react";
import { Link } from "react-router";
import { SellerLines } from "@/components/seller";
import { useStore } from "@/lib/store";

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3.5 px-4 py-3.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:px-4.5">
      <dt className="font-semibold">{title}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

/** O que a pessoa pergunta antes de pagar, junto do botão. */
export function PurchaseBlock() {
  const { paymentInfo, shippingInfo } = useStore();
  return (
    <dl className="mt-5.5 divide-y rounded-base border text-[0.9375rem]">
      {paymentInfo ? <Row title="Pagamento">{paymentInfo}</Row> : null}
      {shippingInfo ? <Row title="Frete">{shippingInfo}</Row> : null}
      {paymentInfo || shippingInfo ? null : (
        <Row title="Pagamento e frete">
          Combinados com a loja antes de fechar o pedido.
        </Row>
      )}
      <Row title="Desistência">
        7 dias depois de receber, com o dinheiro de volta, inclusive o frete.{" "}
        <Link to="/trocas" className="underline underline-offset-4">
          Como desistir
        </Link>
      </Row>
      <Row title="Quem vende">
        <SellerLines />
      </Row>
    </dl>
  );
}
