import { ProductAvailability, ProductStatus } from "@open-commerce/shared";
import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { Types } from "mongoose";
import { TimeStamps } from "./base.model.js";

export class ProductOption {
  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => [String], required: true })
  public values!: string[];
}

export class ProductVariant {
  @prop({ type: () => Types.ObjectId, required: true })
  public _id!: Types.ObjectId;

  /** Um valor por opção, na ordem de `options`. */
  @prop({ type: () => [String], default: [] })
  public optionValues!: string[];

  /** null usa o preço do produto. */
  @prop({ type: () => Number, default: null })
  public priceCents!: number | null;

  @prop({ type: () => Number, required: true })
  public stock!: number;

  @prop({ type: () => Boolean, required: true })
  public active!: boolean;
}

export class ProductImage {
  @prop({ type: () => Types.ObjectId, required: true })
  public _id!: Types.ObjectId;

  /** Nome do arquivo no bucket, sem o sufixo de tamanho. */
  @prop({ type: () => String, required: true })
  public fileId!: string;

  @prop({ type: () => Number, required: true })
  public width!: number;

  @prop({ type: () => Number, required: true })
  public height!: number;

  @prop({ type: () => String, default: "" })
  public alt!: string;
}

/** Linha da ficha técnica. */
export class ProductSpec {
  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, required: true })
  public value!: string;
}

export class ProductPackage {
  @prop({ type: () => Number, required: true })
  public weightGrams!: number;

  @prop({ type: () => Number, required: true })
  public widthCm!: number;

  @prop({ type: () => Number, required: true })
  public heightCm!: number;

  @prop({ type: () => Number, required: true })
  public lengthCm!: number;
}

/** Unidades que já saíram do estoque para um pedido ainda em aberto. */
export class StockReservation {
  @prop({ type: () => String, required: true })
  public orderId!: string;

  @prop({ type: () => String, required: true })
  public variantId!: string;

  @prop({ type: () => Number, required: true })
  public quantity!: number;
}

@index({ slug: 1 }, { unique: true })
@index({ updatedAt: -1, _id: -1 })
@index({ status: 1, createdAt: -1, _id: -1 })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "products" },
})
export class Product extends TimeStamps {
  /** Definido na criação. Não muda com o nome, para não quebrar links. */
  @prop({ type: () => String, required: true })
  public slug!: string;

  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, default: "" })
  public description!: string;

  /** Uma linha, para a vitrine. */
  @prop({ type: () => String, default: "" })
  public summary!: string;

  @prop({ type: () => [ProductSpec], _id: false, default: [] })
  public specs!: ProductSpec[];

  @prop({
    type: () => String,
    required: true,
    enum: ProductStatus,
    default: ProductStatus.DRAFT,
  })
  public status!: ProductStatus;

  @prop({
    type: () => String,
    required: true,
    enum: ProductAvailability,
    default: ProductAvailability.IN_STOCK,
  })
  public availability!: ProductAvailability;

  @prop({ type: () => Number, required: true })
  public priceCents!: number;

  @prop({ type: () => Number, required: true, default: 0 })
  public productionDays!: number;

  @prop({ type: () => ProductPackage, _id: false, default: null })
  public package!: ProductPackage | null;

  @prop({ type: () => [ProductOption], _id: false, default: [] })
  public options!: ProductOption[];

  @prop({ type: () => [ProductVariant], default: [] })
  public variants!: ProductVariant[];

  /** A primeira é a capa. */
  @prop({ type: () => [ProductImage], default: [] })
  public images!: ProductImage[];

  /** Sobe a cada gravação do formulário ou venda; as fotos não mexem nela. */
  @prop({ type: () => Number, required: true, default: 0 })
  public revision!: number;

  /** Produtos antigos não têm o campo, e nenhuma resposta da API o mostra. */
  @prop({ type: () => [StockReservation], _id: false, default: [] })
  public reservations!: StockReservation[];
}

export const ProductModel = getModelForClass(Product);
