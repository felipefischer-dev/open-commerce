import assert from "node:assert/strict";
import { test } from "node:test";
import { headlineSize, widestWord } from "./headline.js";
import { StoreTheme } from "./store-theme.js";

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

test("a conta nunca fica abaixo da largura de verdade da palavra", () => {
  const themes = [StoreTheme.SHOWCASE, StoreTheme.WORKBENCH, StoreTheme.LABEL];
  for (const [word, widths] of Object.entries(MEASURED)) {
    for (const [index, theme] of themes.entries()) {
      const width = widestWord(`Feito à mão: ${word}`, theme);
      const real = widths[index] ?? 0;
      assert.ok(width >= real && width < real * 1.25, `${theme} ${word}`);
    }
  }
});

test("o título diminui com o texto e com a palavra mais comprida", () => {
  assert.equal(headlineSize("Mel puro, colhido aqui"), 0);
  assert.equal(headlineSize("Mochilas e bolsas para usar todo dia"), 1);
  assert.equal(headlineSize("a ".repeat(30).trim()), 2);
  assert.equal(headlineSize("a ".repeat(40).trim()), 3);
  assert.equal(headlineSize("Paralelepípedos"), 2);
  assert.equal(headlineSize("Otorrinolaringologista"), 3);
});
