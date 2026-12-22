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

  /** Sobe a cada gravação. */
  @prop({ type: () => Number, required: true, default: 0 })
  public revision!: number;
}

export const StoreModel = getModelForClass(Store);
