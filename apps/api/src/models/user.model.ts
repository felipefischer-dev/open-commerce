import { UserRole } from "@open-commerce/shared";
import {
  getModelForClass,
  index,
  modelOptions,
  prop,
} from "@typegoose/typegoose";
import { TimeStamps } from "./base.model.js";

/** Quem entra no painel. Clientes da loja não têm conta. */
@index({ login: 1 }, { unique: true })
@modelOptions({
  schemaOptions: { timestamps: true, collection: "users" },
})
export class User extends TimeStamps {
  @prop({ type: () => String, required: true })
  public name!: string;

  @prop({ type: () => String, required: true })
  public login!: string;

  @prop({ type: () => String, required: true })
  public passwordHash!: string;

  /** Tokens emitidos antes desta data deixam de valer. */
  @prop({ type: () => Date })
  public passwordChangedAt?: Date;

  @prop({
    type: () => String,
    required: true,
    enum: UserRole,
    default: UserRole.ADMIN,
  })
  public role!: UserRole;
}

export const UserModel = getModelForClass(User);
