import { TimeStamps as TypegooseTimeStamps } from "@typegoose/typegoose/lib/defaultClasses.js";

/** Redeclara os timestamps como obrigatórios. O schema continua gerando os dois. */
export class TimeStamps extends TypegooseTimeStamps {
  declare public createdAt: Date;
  declare public updatedAt: Date;
}
