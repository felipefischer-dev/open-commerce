import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { contrastRatio, fromOklch, isHexColor, toOklch } from "./color.js";
import {
  STORE_THEME_COLORS,
  STORE_THEME_LABELS,
  type StorePalette,
  StoreTheme,
  storePalette,
  storeStyle,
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

const THEMES = Object.values(StoreTheme);

/** Menor contraste aceito de cada par, em qualquer combinação. */
function pairs(palette: StorePalette): [string, string, number][] {
  const { background, surface, brand, brandForeground } = palette;
  return [
    ...[background, surface].flatMap((back): [string, string, number][] => [
      [palette.foreground, back, 4.5],
      [palette.mutedForeground, back, 4.5],
    ]),
    [brandForeground, brand, 4.5],
    [palette.primaryForeground, palette.primary, 4.5],
    [palette.primaryForeground, palette.primaryHover, 4.5],
    [palette.success, background, 4.5],
    [palette.primaryBorder, background, 3],
    [palette.primaryBorder, surface, 3],
    [palette.input, background, 3],
    [palette.ring, background, 3],
    [palette.ring, surface, 3],
  ];
}

describe("paleta da loja", () => {
  for (const theme of THEMES) {
    for (const background of HARD) {
      for (const primary of HARD) {
        test(`${STORE_THEME_LABELS[theme]} legível com ${primary} sobre ${background}`, () => {
          const palette = storePalette(theme, { primary, background });
          for (const [front, back, min] of pairs(palette)) {
            const ratio = contrastRatio(front, back);
            assert.ok(ratio >= min, `${front} sobre ${back}: ${ratio}`);
          }
          assert.equal(palette.brand, primary);
          assert.equal(palette.background, background);
        });
      }
    }
  }

  test("a borda aparece no fundo e no painel em qualquer combinação", () => {
    const channel = ["00", "80", "ff"];
    const colors = channel.flatMap((r) =>
      channel.flatMap((g) => channel.map((b) => `#${r}${g}${b}`)),
    );
    const check = (primary: string, background: string) => {
      const { ring, surface } = storePalette(StoreTheme.SHOWCASE, {
        primary,
        background,
      });
      for (const back of [background, surface]) {
        const ratio = contrastRatio(ring, back);
        assert.ok(ratio >= 3, `${primary} em ${background}: ${ratio}`);
      }
    };
    check("#310d54", "#2a48d8");
    for (const background of colors) {
      for (const primary of colors) check(primary, background);
    }
  });

  test("no Rótulo o botão usa a cor do texto, não a da marca", () => {
    const colors = STORE_THEME_COLORS[StoreTheme.LABEL];
    const label = storePalette(StoreTheme.LABEL, colors);
    assert.equal(label.primary, label.foreground);
    const showcase = storePalette(StoreTheme.SHOWCASE, colors);
    assert.equal(showcase.primary, colors.primary);
  });

  test("a superfície fica perto do fundo, sem sumir nele", () => {
    for (const theme of THEMES) {
      const { surface, background } = storePalette(
        theme,
        STORE_THEME_COLORS[theme],
      );
      const ratio = contrastRatio(surface, background);
      assert.ok(ratio > 1.1 && ratio < 1.3, String(ratio));
    }
  });

  test("as cores de cada tema já se destacam", () => {
    for (const theme of THEMES) {
      assert.equal(suggestPrimary(theme, STORE_THEME_COLORS[theme]), null);
    }
  });

  test("sugere um tom do mesmo matiz quando o botão some no fundo", () => {
    const colors = { primary: "#ffc629", background: "#ffffff" };
    const suggestion = suggestPrimary(StoreTheme.SHOWCASE, colors);
    assert.ok(suggestion);
    assert.ok(contrastRatio(suggestion, "#ffffff") >= 3);
    const change = toOklch(suggestion).h - toOklch(colors.primary).h;
    assert.ok(Math.abs(change) < 0.1);
    assert.equal(suggestPrimary(StoreTheme.LABEL, colors), null);
  });

  test("as variáveis de CSS incluem marca, superfície e fontes", () => {
    const style = storeStyle(StoreTheme.LABEL, {
      primary: "#f5b521",
      background: "#ffffff",
    });
    assert.equal(style["--brand"], "#f5b521");
    assert.match(style["--surface"] ?? "", /^#/);
    assert.match(style["--font-sans"] ?? "", /Sofia Sans Variable/);
    assert.match(style["--font-display"] ?? "", /Extra Condensed/);
  });
});
