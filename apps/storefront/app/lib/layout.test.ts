import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { StoreTheme, widestWord } from "@open-commerce/shared";
import { image } from "@/testing/fixtures";
import { gridShape, paragraphs, photoSizes, rowSizes } from "./layout";

test("a grade nunca deixa um produto sozinho na linha", () => {
  const four: [number, number[]][] = [
    [0, []],
    [1, [1]],
    [2, [2]],
    [3, [3]],
    [4, [4]],
    [5, [2, 3]],
    [6, [3, 3]],
    [7, [3, 4]],
    [8, [4, 4]],
    [9, [2, 3, 4]],
    [10, [3, 3, 4]],
  ];
  for (const [count, rows] of four) assert.deepEqual(rowSizes(count, 4), rows);
  const three: [number, number[]][] = [
    [4, [2, 2]],
    [5, [2, 3]],
    [6, [3, 3]],
    [7, [2, 2, 3]],
  ];
  for (const [count, rows] of three) assert.deepEqual(rowSizes(count, 3), rows);
});

test("até uma página cheia, as linhas somam o total e nunca diminuem", () => {
  for (const max of [3, 4]) {
    for (let count = 2; count <= 24; count += 1) {
      const rows = rowSizes(count, max);
      assert.equal(
        rows.reduce((sum, size) => sum + size, 0),
        count,
      );
      assert.ok(rows.every((size) => size >= 2 && size <= max));
      assert.deepEqual(
        rows,
        [...rows].sort((a, b) => a - b),
      );
    }
  }
});

test("a foto larga pede arquivo do tamanho em que é desenhada", () => {
  const slots = {
    phone: { ratio: 0.8, vw: 50 },
    desktop: { ratio: 1.5, vw: 36 },
    from: 48,
  };
  assert.equal(
    photoSizes(image(1200, 800), slots),
    "(min-width: 48rem) 36vw, 94vw",
  );
  assert.equal(
    photoSizes(image(800, 1200), slots),
    "(min-width: 48rem) 36vw, 50vw",
  );
});

test("a palavra comum cabe na abertura, mesmo no menor tamanho", () => {
  const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");
  const headline = css.split("@utility headline {")[1]?.split("\n}")[0] ?? "";
  const smallest = [...headline.matchAll(/--size-min: ([\d.]+)rem/g)].map(
    ([, rem]) => Number(rem) * 16,
  );
  const themes = [StoreTheme.SHOWCASE, StoreTheme.WORKBENCH, StoreTheme.LABEL];
  assert.equal(smallest.length, themes.length);
  // Coluna do celular de 320px. Acima do menor tamanho, a conta já a respeita.
  for (const [index, theme] of themes.entries()) {
    const width = (smallest[index] ?? 0) * widestWord("Personalizados", theme);
    assert.ok(width <= 288, `${theme}: ${width}`);
  }
});

test("o formato da grade segue a maioria das fotos", () => {
  const tall = image(800, 1200);
  const wide = image(1200, 800);
  assert.equal(gridShape([tall, tall, wide]), "tall");
  assert.equal(gridShape([wide, wide, tall, null]), "wide");
  assert.equal(gridShape([null]), "square");
  assert.equal(gridShape([]), "square");
});

test("separa os parágrafos e ignora os vazios", () => {
  assert.deepEqual(paragraphs("Um\nsó.\n\n \n\n Dois. "), ["Um\nsó.", "Dois."]);
  assert.deepEqual(paragraphs(" \n\n "), []);
});
