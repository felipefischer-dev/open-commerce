import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { Types } from "mongoose";
import { TimeStamps } from "./base.model.js";

/** Cada instalação atende uma loja: a coleção tem um documento só. */
export const DELIVERY_SETTINGS_KEY = "delivery";

export class PickupSettings {
  @prop({ type: () => Boolean, default: false })
  public enabled!: boolean;

  @prop({ type: () => String, default: "" })
  public address!: string;

  @prop({ type: () => String, default: "" })
  public instructions!: string;

  @prop({ type: () => Number, default: 0 })
  public days!: number;
}

export class CourierTier {
  @prop({ type: () => Types.ObjectId, required: true })
  public _id!: Types.ObjectId;

  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, default: "" })
  public description!: string;

  @prop({ type: () => Number, required: true })
  public priceCents!: number;

  @prop({ type: () => Number, required: true })
  public days!: number;
}

export class CourierSettings {
  @prop({ type: () => Boolean, default: false })
  public enabled!: boolean;

  @prop({ type: () => [CourierTier], default: [] })
  public tiers!: CourierTier[];
}

export class CourierArrangedSettings {
  @prop({ type: () => Boolean, default: false })
  public enabled!: boolean;

  @prop({ type: () => String, default: "" })
  public instructions!: string;
}

export class CarrierSettings {
  @prop({ type: () => Boolean, default: false })
  public enabled!: boolean;

  /** CEP só com dígitos. */
  @prop({ type: () => String, default: "" })
  public originPostalCode!: string;
}

@index({ key: 1 }, { unique: true })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "delivery_settings" },
})
export class DeliverySettings extends TimeStamps {
  @prop({ type: () => String, required: true, default: DELIVERY_SETTINGS_KEY })
  public key!: string;

  /** Onde o motoboy atende. */
  @prop({ type: () => String, default: "" })
  public city!: string;

  @prop({ type: () => String, default: "" })
  public state!: string;

  @prop({ type: () => PickupSettings, _id: false, default: () => ({}) })
  public pickup!: PickupSettings;

  @prop({ type: () => CourierSettings, _id: false, default: () => ({}) })
  public courier!: CourierSettings;

  @prop({
    type: () => CourierArrangedSettings,
    _id: false,
    default: () => ({}),
  })
  public courierArranged!: CourierArrangedSettings;

  @prop({ type: () => CarrierSettings, _id: false, default: () => ({}) })
  public carrier!: CarrierSettings;

  /** Sobe a cada gravação. */
  @prop({ type: () => Number, required: true, default: 0 })
  public revision!: number;
}

export const DeliverySettingsModel = getModelForClass(DeliverySettings);
