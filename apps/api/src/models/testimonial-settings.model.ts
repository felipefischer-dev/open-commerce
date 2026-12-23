import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

/** Cada instalação atende uma loja: a coleção tem um documento só. */
export const TESTIMONIAL_SETTINGS_KEY = "testimonials";

/** Fora de Store para não mexer na revisão do formulário da loja. */
@index({ key: 1 }, { unique: true })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "testimonial_settings" },
})
export class TestimonialSettings extends TimeStamps {
  @prop({
    type: () => String,
    required: true,
    default: TESTIMONIAL_SETTINGS_KEY,
  })
  public key!: string;

  @prop({ type: () => Boolean, required: true, default: false })
  public enabled!: boolean;
}

export const TestimonialSettingsModel = getModelForClass(TestimonialSettings);
