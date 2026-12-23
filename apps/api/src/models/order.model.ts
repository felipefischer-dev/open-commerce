import {
  DeliveryMethod,
  OrderCancelReason,
  OrderEmailKind,
  OrderStatus,
} from "@open-commerce/shared";
import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

/** Cópia do produto na hora da compra: editar o produto não altera o pedido. */
export class OrderItem {
  @prop({ type: () => String, required: true })
  public productId!: string;

  @prop({ type: () => String, required: true })
  public variantId!: string;

  @prop({ type: () => String, required: true })
  public slug!: string;

  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, default: "" })
  public variantLabel!: string;

  @prop({ type: () => String, default: null })
  public thumbUrl!: string | null;

  @prop({ type: () => Number, required: true })
  public quantity!: number;

  @prop({ type: () => Number, required: true })
  public unitPriceCents!: number;

  /**
   * Ocupa estoque; falso em produto sob encomenda. Fica gravado antes da
   * reserva, para a varredura saber o que procurar se o processo cair.
   */
  @prop({ type: () => Boolean, required: true })
  public reserved!: boolean;
}

export class OrderCustomer {
  @prop({ type: () => String, required: true })
  public name!: string;

  /** Em minúsculas. */
  @prop({ type: () => String, required: true })
  public email!: string;

  /** DDD e número, só dígitos. */
  @prop({ type: () => String, required: true })
  public phone!: string;

  /** CPF ou CNPJ sem pontuação. */
  @prop({ type: () => String, default: "" })
  public document!: string;
}

export class OrderAddress {
  @prop({ type: () => String, required: true })
  public postalCode!: string;

  @prop({ type: () => String, required: true })
  public street!: string;

  @prop({ type: () => String, required: true })
  public number!: string;

  @prop({ type: () => String, default: "" })
  public complement!: string;

  @prop({ type: () => String, required: true })
  public district!: string;

  @prop({ type: () => String, required: true })
  public city!: string;

  @prop({ type: () => String, required: true })
  public state!: string;
}

export class OrderDelivery {
  @prop({ type: () => String, required: true })
  public optionId!: string;

  @prop({ type: () => String, required: true, enum: DeliveryMethod })
  public method!: DeliveryMethod;

  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, default: "" })
  public description!: string;

  /** null: a combinar. */
  @prop({ type: () => Number, default: null })
  public days!: number | null;
}

export class OrderEvent {
  @prop({ type: () => String, required: true, enum: OrderStatus })
  public status!: OrderStatus;

  @prop({ type: () => Date, required: true })
  public at!: Date;
}

/** O pagamento que vale para o pedido, lido do Mercado Pago. */
export class OrderPayment {
  /** O número do pagamento no Mercado Pago. */
  @prop({ type: () => String, required: true })
  public id!: string;

  /** "pix", "credit_card"…; como veio. */
  @prop({ type: () => String, default: "" })
  public method!: string;

  @prop({ type: () => Number, required: true })
  public amountCents!: number;

  /** Quando a API soube do pagamento. */
  @prop({ type: () => Date, required: true })
  public paidAt!: Date;

  /**
   * Quando a loja pediu a devolução para cancelar. O pedido pode ser aceito
   * depois de a resposta se perder, então vale continuar consultando.
   */
  @prop({ type: () => Date, default: null })
  public refundRequestedAt!: Date | null;

  @prop({ type: () => Date, default: null })
  public refundedAt!: Date | null;

  /** Quem comprou contestou a cobrança no cartão. */
  @prop({ type: () => Boolean, default: false })
  public chargedBack!: boolean;
}

/** E-mail na fila; sai dela quando é enviado ou quando desiste. */
export class OrderEmail {
  @prop({ type: () => String, required: true, enum: OrderEmailKind })
  public kind!: OrderEmailKind;

  /** Um aviso velho confunde mais do que ajuda. */
  @prop({ type: () => Date, required: true })
  public queuedAt!: Date;

  @prop({ type: () => Number, required: true })
  public attempts!: number;

  /** Antes disso ninguém tenta: ou espera a vez, ou alguém está enviando. */
  @prop({ type: () => Date, required: true })
  public nextAt!: Date;
}

@index({ token: 1 }, { unique: true })
@index({ idempotencyKey: 1 }, { unique: true })
// Pedidos ainda sem número não disputam o índice.
@index(
  { number: 1 },
  { unique: true, partialFilterExpression: { number: { $type: "number" } } },
)
// Uma vaga por pedido em aberto. Sair de "aguardando pagamento" libera a vaga.
@index(
  { "customer.email": 1, openSlot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: OrderStatus.AWAITING_PAYMENT,
      openSlot: { $type: "number" },
    },
  },
)
@index({ createdAt: -1, _id: -1 })
@index({ status: 1, createdAt: -1, _id: -1 })
@index({ status: 1, expiresAt: 1 })
@index({ stockSettled: 1, status: 1 })
@index({ placedAt: 1, createdAt: 1 })
@index({ "customer.email": 1, status: 1 })
@index({ nextPaymentCheckAt: 1 })
@index({ "emails.nextAt": 1 })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "orders" },
})
export class Order extends TimeStamps {
  /** Endereço secreto do acompanhamento: quem tem o token vê o pedido. */
  @prop({ type: () => String, required: true })
  public token!: string;

  /** Repetir o envio com a mesma chave não cria outro pedido. */
  @prop({ type: () => String, required: true })
  public idempotencyKey!: string;

  /** null até o pedido ficar pronto. */
  @prop({ type: () => Number, default: null })
  public number!: number | null;

  @prop({
    type: () => String,
    required: true,
    enum: OrderStatus,
    default: OrderStatus.AWAITING_PAYMENT,
  })
  public status!: OrderStatus;

  @prop({ type: () => String, enum: OrderCancelReason, default: null })
  public cancelReason!: OrderCancelReason | null;

  /** Vaga do e-mail entre os pedidos em aberto, a partir de 1. */
  @prop({ type: () => Number, default: null })
  public openSlot!: number | null;

  /** null enquanto o estoque é reservado; esses pedidos não aparecem. */
  @prop({ type: () => Date, default: null })
  public placedAt!: Date | null;

  @prop({ type: () => Date, default: null })
  public expiresAt!: Date | null;

  @prop({ type: () => Date, default: null })
  public paidAt!: Date | null;

  /** O estoque reservado já voltou (cancelado) ou já saiu de vez (entregue). */
  @prop({ type: () => Boolean, required: true, default: false })
  public stockSettled!: boolean;

  @prop({ type: () => [OrderItem], _id: false, required: true })
  public items!: OrderItem[];

  @prop({ type: () => Number, required: true })
  public subtotalCents!: number;

  /** null: combinado direto com a loja. */
  @prop({ type: () => Number, default: null })
  public deliveryCents!: number | null;

  @prop({ type: () => Number, required: true })
  public totalCents!: number;

  @prop({ type: () => Number, required: true })
  public productionDays!: number;

  @prop({ type: () => OrderCustomer, _id: false, required: true })
  public customer!: OrderCustomer;

  @prop({ type: () => OrderDelivery, _id: false, required: true })
  public delivery!: OrderDelivery;

  /** null na retirada. */
  @prop({ type: () => OrderAddress, _id: false, default: null })
  public address!: OrderAddress | null;

  @prop({ type: () => String, default: "" })
  public note!: string;

  @prop({ type: () => String, default: "" })
  public trackingCode!: string;

  @prop({ type: () => String, default: null })
  public paymentUrl!: string | null;

  /** Pedidos antigos não têm este campo nem os três seguintes. */
  @prop({ type: () => OrderPayment, _id: false, default: null })
  public payment!: OrderPayment | null;

  /** Última consulta ao Mercado Pago que deu certo. */
  @prop({ type: () => Date, default: null })
  public paymentCheckedAt!: Date | null;

  /** null quando não há o que consultar. */
  @prop({ type: () => Date, default: null })
  public nextPaymentCheckAt!: Date | null;

  @prop({ type: () => [OrderEmail], _id: false, default: [] })
  public emails!: OrderEmail[];

  @prop({ type: () => [OrderEvent], _id: false, default: [] })
  public history!: OrderEvent[];
}

export const OrderModel = getModelForClass(Order);
