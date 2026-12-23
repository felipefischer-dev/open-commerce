import type { StoreColors, StoreTheme } from "@open-commerce/shared";
import { STORE_KEY, type Store, StoreModel } from "../../models/store.model.js";
import { httpError, isDuplicateKey } from "../../utils/errors.js";
import type { SaveStoreInput } from "./store.schema.js";

/** Tudo aqui aparece na loja: a leitura é pública. */
export interface StoreDto {
  /** Vazio até a primeira gravação. */
  name: string;
  theme: StoreTheme;
  colors: StoreColors;
  document: string;
  address: string;
  email: string;
  whatsapp: string;
  returnPolicy: string;
  revision: number;
}

type StoreFields = Pick<Store, keyof StoreDto>;

function toStore(row: StoreFields): StoreDto {
  return {
    name: row.name,
    theme: row.theme,
    colors: {
      primary: row.colors.primary,
      background: row.colors.background,
    },
    document: row.document,
    address: row.address,
    email: row.email,
    whatsapp: row.whatsapp,
    returnPolicy: row.returnPolicy,
    revision: row.revision,
  };
}

function staleStore() {
  return httpError(
    409,
    "Os dados da loja mudaram depois que você abriu a página. Recarregue para ver a versão atual.",
  );
}

export async function read(): Promise<StoreDto> {
  const row = await StoreModel.findOne({ key: STORE_KEY }).lean();
  // Antes da primeira gravação, valem os padrões do model.
  return toStore(row ?? new StoreModel());
}

export async function save({
  revision,
  ...input
}: SaveStoreInput): Promise<StoreDto> {
  // Sem o índice único, duas primeiras gravações criariam duas lojas.
  await StoreModel.init();
  try {
    const row = await StoreModel.findOneAndUpdate(
      { key: STORE_KEY, revision },
      { $set: input, $inc: { revision: 1 } },
      // Só a primeira gravação cria. Com a loja já criada, a revisão errada
      // esbarra na chave única.
      {
        upsert: revision === 0,
        returnDocument: "after",
        setDefaultsOnInsert: false,
      },
    ).lean();
    if (row) return toStore(row);
  } catch (error) {
    if (!isDuplicateKey(error, "key")) throw error;
  }
  throw staleStore();
}

export * as StoreService from "./store.service.js";
