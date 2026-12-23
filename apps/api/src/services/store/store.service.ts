import type { StoreColors, StoreTheme } from "@open-commerce/shared";
import {
  STORE_KEY,
  type Store,
  type StoreImage,
  StoreModel,
} from "../../models/store.model.js";
import {
  httpError,
  isDuplicateKey,
  retryOnDuplicateKey,
} from "../../utils/errors.js";
import { mediaUrls } from "../../utils/media.js";
import type { SaveStoreInput } from "./store.schema.js";

export interface StoreImageDto {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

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
  /** Razão social ou nome completo. */
  legalName: string;
  /** Frase de abertura. */
  tagline: string;
  /** Texto de apoio da abertura. */
  intro: string;
  /** História da loja. */
  about: string;
  coverAlt: string;
  aboutPhotoAlt: string;
  paymentInfo: string;
  shippingInfo: string;
  logo: StoreImageDto | null;
  cover: StoreImageDto | null;
  aboutPhoto: StoreImageDto | null;
  revision: number;
}

type LateField =
  | "legalName"
  | "tagline"
  | "intro"
  | "about"
  | "coverAlt"
  | "aboutPhotoAlt"
  | "paymentInfo"
  | "shippingInfo"
  | "logo"
  | "cover"
  | "aboutPhoto";

/** Lojas salvas antes destes campos não os têm, e o `.lean()` não os completa. */
type StoreFields = Pick<Store, Exclude<keyof StoreDto, LateField>> &
  Partial<Pick<Store, LateField>>;

function toImage(image: StoreImage | null | undefined): StoreImageDto | null {
  if (!image) return null;
  const urls = mediaUrls(image.fileId);
  return {
    url: urls.large,
    thumbUrl: urls.thumb,
    width: image.width,
    height: image.height,
  };
}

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
    legalName: row.legalName ?? "",
    tagline: row.tagline ?? "",
    intro: row.intro ?? "",
    about: row.about ?? "",
    coverAlt: row.coverAlt ?? "",
    aboutPhotoAlt: row.aboutPhotoAlt ?? "",
    paymentInfo: row.paymentInfo ?? "",
    shippingInfo: row.shippingInfo ?? "",
    logo: toImage(row.logo),
    cover: toImage(row.cover),
    aboutPhoto: toImage(row.aboutPhoto),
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
    // A repetição cobre a primeira foto, que cria a loja sem mudar a revisão.
    const row = await retryOnDuplicateKey("key", () =>
      StoreModel.findOneAndUpdate(
        { key: STORE_KEY, revision },
        { $set: input, $inc: { revision: 1 } },
        // Só a primeira gravação cria. Com a loja já criada, a revisão errada
        // esbarra na chave única.
        {
          upsert: revision === 0,
          returnDocument: "after",
          setDefaultsOnInsert: false,
        },
      )
        .lean()
        .exec(),
    );
    if (row) return toStore(row);
  } catch (error) {
    if (!isDuplicateKey(error, "key")) throw error;
  }
  throw staleStore();
}

export * as StoreService from "./store.service.js";
