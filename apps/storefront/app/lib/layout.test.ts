import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { StoreTheme } from "@open-commerce/shared";
import { image } from "@/testing/fixtures";
import {
  gridShape,
  headlineSize,
  paragraphs,
  photoFit,
  photoSizes,
  rowSizes,
  widestWord,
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
  // Vale o espaço mais diferente da foto, seja no celular ou no computador.
  const wide = image(1500, 1000);
  assert.equal(photoFit(wide, 1.25, 0.7), "contain");
  assert.equal(photoFit(wide, 0.7, 1.25), "contain");
  assert.equal(photoFit(wide, 1.25, 0.8), "cover");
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

/** Largura das palavras medida no navegador com a fonte de título, em em. */
const MEASURED: Record<
  string,
  [showcase: number, bench: number, label: number]
> = {
  Restaurante: [5.464, 5.865, 3.86],
  Chocolates: [5.115, 5.301, 3.51],
  Artesanato: [5.014, 5.334, 3.533],
  Marcenaria: [5.156, 5.624, 3.499],
  Cosméticos: [5.294, 5.546, 3.673],
  Encadernação: [6.486, 6.859, 4.357],
  Personalizados: [6.777, 7.299, 4.693],
  Cerâmicas: [4.815, 5.086, 3.261],
};

test("a palavra comum cabe na coluna, no tamanho que a página calcula", () => {
  const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");
  const headline = css.split("@utility headline {")[1]?.split("\n}")[0] ?? "";
  const smallest = [...headline.matchAll(/--size-min: ([\d.]+)rem/g)].map(
    ([, rem]) => Number(rem) * 16,
  );
  assert.equal(smallest.length, 3);
  const themes = [StoreTheme.SHOWCASE, StoreTheme.WORKBENCH, StoreTheme.LABEL];
  // Da coluna do celular de 320px à da abertura em tela grande.
  for (const column of [288, 328, 400, 520, 700]) {
    for (const [word, widths] of Object.entries(MEASURED)) {
      for (const [index, theme] of themes.entries()) {
        const size = Math.max(
          smallest[index] ?? 0,
          column / widestWord(`Feito à mão: ${word}`, theme),
        );
        const width = size * (widths[index] ?? 0);
        assert.ok(width <= column, `${theme} ${word}: ${width} em ${column}`);
      }
    }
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
