import { STORE_THEME_COLORS, StoreTheme } from "@open-commerce/shared";
import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

/** Cada instalação atende uma loja: a coleção tem um documento só. */
export const STORE_KEY = "store";

const defaultColors = STORE_THEME_COLORS[StoreTheme.ESSENTIAL];

export class StoreColorChoice {
  @prop({ type: () => String, required: true })
  public primary!: string;

  @prop({ type: () => String, required: true })
  public background!: string;
}

export class StoreImage {
  /** Nome do arquivo no bucket, sem o sufixo de tamanho. */
  @prop({ type: () => String, required: true })
  public fileId!: string;

  @prop({ type: () => Number, required: true })
  public width!: number;

  @prop({ type: () => Number, required: true })
  public height!: number;
}

@index({ key: 1 }, { unique: true })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "stores" },
})
export class Store extends TimeStamps {
  @prop({ type: () => String, required: true, default: STORE_KEY })
  public key!: string;

  @prop({ type: () => String, default: "" })
  public name!: string;

  @prop({
    type: () => String,
    required: true,
    enum: StoreTheme,
    default: StoreTheme.ESSENTIAL,
  })
  public theme!: StoreTheme;

  @prop({
    type: () => StoreColorChoice,
    _id: false,
    required: true,
    default: () => ({ ...defaultColors }),
  })
  public colors!: StoreColorChoice;

  /** CPF ou CNPJ sem pontuação. */
  @prop({ type: () => String, default: "" })
  public document!: string;

  @prop({ type: () => String, default: "" })
  public address!: string;

  @prop({ type: () => String, default: "" })
  public email!: string;

  /** DDD e número, só dígitos. */
  @prop({ type: () => String, default: "" })
  public whatsapp!: string;

  @prop({ type: () => String, default: "" })
  public returnPolicy!: string;

  /** Razão social ou nome completo. */
  @prop({ type: () => String, default: "" })
  public legalName!: string;

  /** Frase de abertura. */
  @prop({ type: () => String, default: "" })
  public tagline!: string;

  /** Texto de apoio da abertura. */
  @prop({ type: () => String, default: "" })
  public intro!: string;

  /** História da loja. */
  @prop({ type: () => String, default: "" })
  public about!: string;

  @prop({ type: () => String, default: "" })
  public coverAlt!: string;

  @prop({ type: () => String, default: "" })
  public aboutPhotoAlt!: string;

  @prop({ type: () => String, default: "" })
  public paymentInfo!: string;

  @prop({ type: () => String, default: "" })
  public shippingInfo!: string;

  @prop({ type: () => StoreImage, _id: false, default: null })
  public logo!: StoreImage | null;

  @prop({ type: () => StoreImage, _id: false, default: null })
  public cover!: StoreImage | null;

  @prop({ type: () => StoreImage, _id: false, default: null })
  public aboutPhoto!: StoreImage | null;

  /** Sobe a cada gravação do formulário; as fotos não mexem nela. */
  @prop({ type: () => Number, required: true, default: 0 })
  public revision!: number;
}

export const StoreModel = getModelForClass(Store);
