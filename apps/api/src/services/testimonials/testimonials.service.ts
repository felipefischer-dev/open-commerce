import { randomUUID } from "node:crypto";
import type { TestimonialSource } from "@open-commerce/shared";
import {
  assertStorageEnabled,
  discardObjects,
  isStorageEnabled,
} from "../../infra/storage.js";
import { processImage } from "../../internal/image-processing.js";
import { deleteBoth, uploadBoth } from "../../internal/photo-storage.js";
import {
  type Testimonial,
  TestimonialModel,
  type TestimonialPhoto,
} from "../../models/testimonial.model.js";
import {
  TESTIMONIAL_SETTINGS_KEY,
  TestimonialSettingsModel,
} from "../../models/testimonial-settings.model.js";
import { httpError } from "../../utils/errors.js";
import { mediaKeys, mediaUrls } from "../../utils/media.js";
import type {
  SaveTestimonialInput,
  TestimonialSettingsInput,
  TestimonialVisibilityInput,
} from "./testimonials.schema.js";

const PUBLIC_SAMPLE_SIZE = 6;

export interface TestimonialPhotoDto {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

export interface TestimonialDto {
  id: string;
  name: string;
  text: string;
  /** null quando o cliente não deu nota. */
  rating: number | null;
  source: TestimonialSource;
  visible: boolean;
  photo: TestimonialPhotoDto | null;
  /** Quando a loja confirmou a autorização do cliente. */
  consentedAt: string;
  createdAt: string;
}

export interface TestimonialsDto {
  enabled: boolean;
  items: TestimonialDto[];
}

export interface TestimonialSettingsDto {
  enabled: boolean;
}

/** Público */
export interface PublicTestimonialDto {
  id: string;
  name: string;
  text: string;
  rating: number | null;
  source: TestimonialSource;
  photo: TestimonialPhotoDto | null;
}

type PublicTestimonialLean = Pick<
  Testimonial,
  "name" | "text" | "rating" | "source" | "photo"
> & { _id: unknown };

type TestimonialLean = PublicTestimonialLean &
  Pick<Testimonial, "visible" | "consentedAt" | "createdAt">;

function toPhoto(photo: TestimonialPhoto): TestimonialPhotoDto {
  const urls = mediaUrls(photo.fileId);
  return {
    url: urls.large,
    thumbUrl: urls.thumb,
    width: photo.width,
    height: photo.height,
  };
}

function toPublicTestimonial(row: PublicTestimonialLean): PublicTestimonialDto {
  return {
    id: String(row._id),
    name: row.name,
    text: row.text,
    rating: row.rating,
    source: row.source,
    photo: row.photo ? toPhoto(row.photo) : null,
  };
}

function toTestimonial(row: TestimonialLean): TestimonialDto {
  return {
    id: String(row._id),
    name: row.name,
    text: row.text,
    rating: row.rating,
    source: row.source,
    visible: row.visible,
    photo: row.photo ? toPhoto(row.photo) : null,
    consentedAt: row.consentedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function testimonialNotFound() {
  return httpError(404, "Depoimento não encontrado");
}

function photoNotFound() {
  return httpError(404, "Foto não encontrada");
}

/** `consent` não vai para o banco: o que fica é a data da confirmação. */
function toFields(input: SaveTestimonialInput) {
  return {
    name: input.name,
    text: input.text,
    rating: input.rating,
    source: input.source,
    consentedAt: new Date(),
  };
}

async function discardPhoto(photo: TestimonialPhoto | null): Promise<void> {
  if (photo) await discardObjects(Object.values(mediaKeys(photo.fileId)));
}

/**
 * Para a remoção pedida pela loja: apaga antes de gravar no banco e lança se o
 * R2 falhar. Depois da gravação o fileId se perderia, e a foto de quem retirou
 * a autorização continuaria em `/media`. Com o R2 desligado nada é servido.
 */
async function erasePhoto(photo: TestimonialPhoto): Promise<void> {
  if (isStorageEnabled()) await deleteBoth(mediaKeys(photo.fileId));
  else await discardPhoto(photo);
}

async function isEnabled(): Promise<boolean> {
  const row = await TestimonialSettingsModel.findOne({
    key: TESTIMONIAL_SETTINGS_KEY,
  }).lean();
  return row?.enabled ?? false;
}

/** Do mais novo para o mais antigo. */
export async function list(): Promise<TestimonialsDto> {
  const [enabled, rows] = await Promise.all([
    isEnabled(),
    TestimonialModel.find().sort({ createdAt: -1, _id: -1 }).lean(),
  ]);
  return { enabled, items: rows.map(toTestimonial) };
}

/** Público: visíveis sorteados a cada leitura. Vazio com a seção desligada. */
export async function listPublic(): Promise<PublicTestimonialDto[]> {
  if (!(await isEnabled())) return [];
  const rows = await TestimonialModel.aggregate<PublicTestimonialLean>([
    { $match: { visible: true } },
    { $sample: { size: PUBLIC_SAMPLE_SIZE } },
  ]);
  return rows.map(toPublicTestimonial);
}

export async function saveSettings(
  input: TestimonialSettingsInput,
): Promise<TestimonialSettingsDto> {
  // Sem o índice único, duas primeiras gravações criariam dois documentos.
  await TestimonialSettingsModel.init();
  const row = await TestimonialSettingsModel.findOneAndUpdate(
    { key: TESTIMONIAL_SETTINGS_KEY },
    { $set: { enabled: input.enabled } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  return { enabled: row.enabled };
}

export async function create(
  input: SaveTestimonialInput,
): Promise<TestimonialDto> {
  return toTestimonial(await TestimonialModel.create(toFields(input)));
}

export async function update(
  id: string,
  input: SaveTestimonialInput,
): Promise<TestimonialDto> {
  const updated = await TestimonialModel.findOneAndUpdate(
    { _id: id },
    { $set: toFields(input) },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw testimonialNotFound();
  return toTestimonial(updated);
}

export async function setVisibility(
  id: string,
  input: TestimonialVisibilityInput,
): Promise<TestimonialDto> {
  const updated = await TestimonialModel.findOneAndUpdate(
    { _id: id },
    { $set: { visible: input.visible } },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw testimonialNotFound();
  return toTestimonial(updated);
}

export async function remove(id: string): Promise<void> {
  const current = await TestimonialModel.findOne({ _id: id }).lean();
  if (!current) throw testimonialNotFound();
  if (current.photo) await erasePhoto(current.photo);

  const removed = await TestimonialModel.findOneAndDelete({ _id: id }).lean();
  if (!removed) throw testimonialNotFound();
  // Um envio pode ter trocado a foto entre a leitura e a exclusão.
  if (removed.photo?.fileId !== current.photo?.fileId) {
    await discardPhoto(removed.photo);
  }
}

/** `readPhoto` só roda depois das conferências que não dependem do arquivo. */
export async function savePhoto(
  id: string,
  readPhoto: () => Promise<Buffer>,
): Promise<TestimonialDto> {
  if (!(await TestimonialModel.exists({ _id: id }))) {
    throw testimonialNotFound();
  }
  assertStorageEnabled();

  const image = await processImage(await readPhoto());
  const photo: TestimonialPhoto = {
    fileId: randomUUID(),
    width: image.width,
    height: image.height,
  };

  async function store() {
    try {
      await uploadBoth(mediaKeys(photo.fileId), image);
      // O documento anterior diz qual foto esta gravação substituiu, mesmo com
      // dois envios ao mesmo tempo.
      const previous = await TestimonialModel.findOneAndUpdate(
        { _id: id },
        { $set: { photo } },
        { returnDocument: "before" },
      ).lean();
      if (!previous) throw testimonialNotFound();
      return previous;
    } catch (error) {
      await discardPhoto(photo);
      throw error;
    }
  }

  const previous = await store();
  await discardPhoto(previous.photo);
  return toTestimonial({ ...previous, photo });
}

export async function removePhoto(id: string): Promise<TestimonialDto> {
  const current = await TestimonialModel.findOne({ _id: id }).lean();
  if (!current?.photo) throw photoNotFound();
  await erasePhoto(current.photo);

  const updated = await TestimonialModel.findOneAndUpdate(
    { _id: id, "photo.fileId": current.photo.fileId },
    { $set: { photo: null } },
    { returnDocument: "after" },
  ).lean();
  if (updated) return toTestimonial(updated);
  if (await TestimonialModel.exists({ _id: id, photo: { $ne: null } })) {
    throw httpError(
      409,
      "A foto mudou enquanto era removida. Confira a atual.",
    );
  }
  throw photoNotFound();
}

export * as TestimonialsService from "./testimonials.service.js";
