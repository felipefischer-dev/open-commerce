import { getModelForClass, modelOptions, prop } from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

/** Sequências numéricas; o `_id` é o nome da sequência. */
@modelOptions({
  schemaOptions: { timestamps: true, collection: "counters" },
})
export class Counter extends TimeStamps {
  @prop({ type: () => String, required: true })
  public _id!: string;

  /** Quantos números já saíram. */
  @prop({ type: () => Number, required: true })
  public value!: number;
}

export const CounterModel = getModelForClass(Counter);
