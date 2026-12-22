import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  combinationKey,
  countCombinations,
  listCombinations,
  matchesCombinations,
} from "./variants.js";

const options = [{ values: ["Azul", "Preto"] }, { values: ["P", "M"] }];

function variants(...rows: string[][]) {
  return rows.map((optionValues) => ({ optionValues }));
}

describe("variant combinations", () => {
  test("lists the cartesian product in option order", () => {
    assert.deepEqual(listCombinations(options), [
      ["Azul", "P"],
      ["Azul", "M"],
      ["Preto", "P"],
      ["Preto", "M"],
    ]);
    assert.equal(countCombinations(options), 4);
  });

  test("a product without options has a single empty combination", () => {
    assert.deepEqual(listCombinations([]), [[]]);
    assert.equal(countCombinations([]), 1);
    assert.equal(matchesCombinations([], variants([])), true);
    assert.equal(matchesCombinations([], []), false);
  });

  test("does not confuse values that contain separators", () => {
    assert.notEqual(combinationKey(["a,b", "c"]), combinationKey(["a", "b,c"]));
  });

  test("accepts the full set in any order", () => {
    const full = variants(
      ["Preto", "M"],
      ["Azul", "P"],
      ["Preto", "P"],
      ["Azul", "M"],
    );
    assert.equal(matchesCombinations(options, full), true);
  });

  test("rejects a missing, extra, repeated or swapped combination", () => {
    const base = [
      ["Azul", "P"],
      ["Azul", "M"],
      ["Preto", "P"],
    ];
    assert.equal(matchesCombinations(options, variants(...base)), false);
    for (const last of [
      ["Azul", "P"],
      ["Verde", "M"],
      ["M", "Preto"],
    ]) {
      assert.equal(
        matchesCombinations(options, variants(...base, last)),
        false,
      );
    }
    const extra = variants(...base, ["Preto", "M"], ["Verde", "M"]);
    assert.equal(matchesCombinations(options, extra), false);
  });
});
