import assert from "node:assert/strict";
import { test } from "node:test";
import {
  coverOpens,
  openingProduct,
  photoFit,
  secondProduct,
} from "./opening.js";
import { STORE_COVER_MIN_WIDTH } from "./store.js";

function photo(width: number, height: number) {
  return { width, height };
}

test("a foto só é cortada se metade dela continua à vista", () => {
  assert.equal(photoFit(photo(1000, 1000), 0.8), "cover");
  assert.equal(photoFit(photo(1500, 1000), 0.8), "cover");
  assert.equal(photoFit(photo(500, 1000), 1), "cover");
  assert.equal(photoFit(photo(300, 700), 1), "contain");
  assert.equal(photoFit(photo(900, 260), 0.8), "contain");
  // Vale o espaço mais diferente da foto, seja no celular ou no computador.
  const wide = photo(1500, 1000);
  assert.equal(photoFit(wide, 1.25, 0.7), "contain");
  assert.equal(photoFit(wide, 0.7, 1.25), "contain");
  assert.equal(photoFit(wide, 1.25, 0.8), "cover");
});

test("abre com a primeira foto larga, sem formato extremo", () => {
  assert.equal(coverOpens(photo(STORE_COVER_MIN_WIDTH, 600)), true);
  assert.equal(coverOpens(photo(STORE_COVER_MIN_WIDTH - 1, 600)), false);
  assert.equal(coverOpens(null), false);
  const good = { cover: photo(800, 800) };
  const refused = [
    { cover: null },
    { cover: photo(799, 799) },
    { cover: photo(900, 1600) },
    { cover: photo(1600, 800) },
  ];
  assert.equal(openingProduct([...refused, good]), good);
  assert.equal(openingProduct(refused), undefined);
});

test("a segunda foto é de outro produto e cabe no espaço largo", () => {
  const opener = { cover: photo(1200, 900) };
  const second = { cover: photo(600, 600) };
  const refused = [
    { cover: null },
    { cover: photo(599, 599) },
    { cover: photo(800, 1200) },
  ];
  assert.equal(secondProduct([opener, ...refused, second], opener), second);
  assert.equal(secondProduct([opener, ...refused], opener), undefined);
});
