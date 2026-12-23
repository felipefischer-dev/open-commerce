import assert from "node:assert/strict";
import { test } from "node:test";
import { image } from "@/testing/fixtures";
import {
  gridShape,
  headlineSize,
  paragraphs,
  photoFit,
  rowSizes,
} from "./layout";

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

test("a foto só é cortada se metade dela continua à vista", () => {
  assert.equal(photoFit(image(1000, 1000), 0.8), "cover");
  assert.equal(photoFit(image(1500, 1000), 0.8), "cover");
  assert.equal(photoFit(image(500, 1000), 1), "cover");
  assert.equal(photoFit(image(300, 700), 1), "contain");
  assert.equal(photoFit(image(900, 260), 0.8), "contain");
});

test("o formato da grade segue a maioria das fotos", () => {
  const tall = image(800, 1200);
  const wide = image(1200, 800);
  assert.equal(gridShape([tall, tall, wide]), "tall");
  assert.equal(gridShape([wide, wide, tall, null]), "wide");
  assert.equal(gridShape([null]), "square");
  assert.equal(gridShape([]), "square");
});

test("o título diminui com o texto e com a palavra mais comprida", () => {
  assert.equal(headlineSize("Mel puro, colhido aqui"), 0);
  assert.equal(headlineSize("Mochilas e bolsas para usar todo dia"), 1);
  assert.equal(headlineSize("a ".repeat(30).trim()), 2);
  assert.equal(headlineSize("a ".repeat(40).trim()), 3);
  assert.equal(headlineSize("Paralelepípedos"), 2);
  assert.equal(headlineSize("Otorrinolaringologista"), 3);
});

test("separa os parágrafos e ignora os vazios", () => {
  assert.deepEqual(paragraphs("Um\nsó.\n\n \n\n Dois. "), ["Um\nsó.", "Dois."]);
  assert.deepEqual(paragraphs(" \n\n "), []);
});
