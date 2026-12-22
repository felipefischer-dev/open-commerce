import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { contrastRatio, fromOklch, isHexColor, toOklch } from "./color.js";
import {
  STORE_THEME_COLORS,
  storePalette,
  suggestPrimary,
} from "./store-theme.js";

const HARD = [
  "#ffffff",
  "#000000",
  "#ffff00",
  "#777777",
  "#808080",
  "#ff0000",
  "#00ff00",
  "#0000ff",
  "#1e3a5f",
  "#ffc629",
];

describe("cores", () => {
  test("mede o contraste da WCAG", () => {
    assert.equal(contrastRatio("#000000", "#ffffff"), 21);
    assert.equal(contrastRatio("#ffffff", "#ffffff"), 1);
    assert.ok(Math.abs(contrastRatio("#777777", "#ffffff") - 4.48) < 0.01);
  });

  test("vai e volta do OKLCH sem mudar a cor", () => {
    for (const color of HARD) assert.equal(fromOklch(toOklch(color)), color);
  });

  test("fora do sRGB, mantém o matiz", () => {
    const { h } = toOklch("#0000ff");
    const pale = toOklch(fromOklch({ l: 0.8, c: 0.3, h }));
    assert.ok(Math.abs(pale.h - h) < 0.05);
  });

  test("recusa o que não é cor", () => {
    assert.equal(isHexColor("#fff"), false);
    assert.equal(isHexColor("red"), false);
    assert.throws(() => contrastRatio("red", "#ffffff"));
  });
});

describe("paleta da loja", () => {
  for (const background of HARD) {
    for (const primary of HARD) {
      test(`continua legível com ${primary} sobre ${background}`, () => {
        const palette = storePalette({ primary, background });
        const pairs: [string, string, number][] = [
          [palette.foreground, palette.background, 4.5],
          [palette.foreground, palette.card, 4.5],
          [palette.mutedForeground, palette.background, 4.5],
          [palette.mutedForeground, palette.card, 4.5],
          [palette.primaryForeground, palette.primary, 4.5],
          [palette.primaryForeground, palette.primaryHover, 4.5],
          [palette.destructive, palette.background, 4.5],
          [palette.success, palette.background, 4.5],
          [palette.primaryBorder, palette.background, 3],
          [palette.input, palette.background, 3],
          [palette.ring, palette.background, 3],
        ];
        for (const [front, back, min] of pairs) {
          assert.ok(
            contrastRatio(front, back) >= min,
            `${front} sobre ${back}: ${contrastRatio(front, back)}`,
          );
        }
        assert.equal(palette.primary, primary);
        assert.equal(palette.background, background);
      });
    }
  }

  test("as cores de cada tema já se destacam", () => {
    for (const colors of Object.values(STORE_THEME_COLORS)) {
      assert.equal(suggestPrimary(colors), null);
    }
  });

  test("sugere um tom do mesmo matiz quando o botão some no fundo", () => {
    const colors = { primary: "#ffc629", background: "#ffffff" };
    const suggestion = suggestPrimary(colors);
    assert.ok(suggestion);
    assert.ok(contrastRatio(suggestion, "#ffffff") >= 3);
    const change = toOklch(suggestion).h - toOklch(colors.primary).h;
    assert.ok(Math.abs(change) < 0.1);
  });
});
