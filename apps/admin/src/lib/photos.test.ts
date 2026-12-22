import assert from "node:assert/strict";
import { test } from "node:test";
import { IMAGE_MAX_BYTES } from "@open-commerce/shared";
import { addProblem, moveItem, photoError } from "@/lib/photos";

test("tipo e tamanho são conferidos antes de enviar", () => {
  assert.equal(photoError({ type: "image/jpeg", size: IMAGE_MAX_BYTES }), null);
  assert.match(
    photoError({ type: "image/jpeg", size: IMAGE_MAX_BYTES + 1 }) ?? "",
    /10 MB/,
  );
  assert.match(photoError({ type: "image/heic", size: 1 }) ?? "", /JPG/);
  assert.match(photoError({ type: "", size: 1 }) ?? "", /JPG/);
});

test("arquivos com o mesmo problema ficam juntos", () => {
  let problems = addProblem([], "Grande", "a.jpg");
  problems = addProblem(problems, "Tipo", "b.gif");
  problems = addProblem(problems, "Grande", "c.jpg");
  assert.deepEqual(problems, [
    { message: "Grande", files: ["a.jpg", "c.jpg"] },
    { message: "Tipo", files: ["b.gif"] },
  ]);
});

test("mover troca com o vizinho e para nas pontas", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (id: string, step: -1 | 1) =>
    moveItem(items, id, step)
      .map((item) => item.id)
      .join("");
  assert.equal(ids("b", -1), "bac");
  assert.equal(ids("b", 1), "acb");
  assert.equal(ids("a", -1), "abc");
  assert.equal(ids("c", 1), "abc");
  assert.equal(ids("x", 1), "abc");
});
