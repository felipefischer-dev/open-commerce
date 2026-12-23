import { TestimonialSource } from "@open-commerce/shared";
import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

export class TestimonialPhoto {
  /** Nome do arquivo no bucket, sem o sufixo de tamanho. */
  @prop({ type: () => String, required: true })
  public fileId!: string;

  @prop({ type: () => Number, required: true })
  public width!: number;

  @prop({ type: () => Number, required: true })
  public height!: number;
}

@index({ createdAt: -1, _id: -1 })
@index({ visible: 1 })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "testimonials" },
})
export class Testimonial extends TimeStamps {
  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, required: true })
  public text!: string;

  /** null quando o cliente não deu nota. */
  @prop({ type: () => Number, default: null })
  public rating!: number | null;

  @prop({ type: () => String, required: true, enum: TestimonialSource })
  public source!: TestimonialSource;

  @prop({ type: () => Boolean, required: true, default: true })
  public visible!: boolean;

  @prop({ type: () => TestimonialPhoto, _id: false, default: null })
  public photo!: TestimonialPhoto | null;

  /** Quando a loja confirmou a autorização do cliente. */
  @prop({ type: () => Date, required: true })
  public consentedAt!: Date;
}

export const TestimonialModel = getModelForClass(Testimonial);
