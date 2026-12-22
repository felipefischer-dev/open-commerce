import { IMAGE_CONTENT_TYPES, IMAGE_MAX_BYTES } from "@open-commerce/shared";

/** Arquivos que não entraram, juntos por motivo. */
export interface PhotoProblem {
  message: string;
  files: string[];
}

/** Motivo para nem enviar o arquivo, ou null. */
export function photoError(file: Pick<File, "type" | "size">): string | null {
  if (!IMAGE_CONTENT_TYPES.some((type) => type === file.type)) {
    return "Use fotos em JPG, PNG ou WebP";
  }
  if (file.size > IMAGE_MAX_BYTES) {
    return `Cada foto pode ter até ${IMAGE_MAX_BYTES / 1024 / 1024} MB`;
  }
  return null;
}

export function addProblem(
  problems: readonly PhotoProblem[],
  message: string,
  file: string,
): PhotoProblem[] {
  const known = problems.some((problem) => problem.message === message);
  if (!known) return [...problems, { message, files: [file] }];
  return problems.map((problem) =>
    problem.message === message
      ? { ...problem, files: [...problem.files, file] }
      : problem,
  );
}

/** Há descrição digitada que o servidor ainda não tem. */
export function hasUnsavedDescription(
  images: readonly { id: string; alt: string }[],
  drafts: ReadonlyMap<string, string>,
): boolean {
  return images.some(({ id, alt }) => {
    const draft = drafts.get(id);
    return draft !== undefined && draft.trim() !== alt;
  });
}

export function moveItem<T extends { id: string }>(
  items: readonly T[],
  id: string,
  step: -1 | 1,
): T[] {
  const from = items.findIndex((item) => item.id === id);
  const item = items[from];
  const to = from + step;
  if (!item || to < 0 || to >= items.length) return [...items];
  return items.toSpliced(from, 1).toSpliced(to, 0, item);
}
