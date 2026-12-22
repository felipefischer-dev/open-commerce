import assert from "node:assert/strict";
import { test } from "node:test";
import { canMoveFocus } from "@/lib/focus";

test("o foco só anda se está solto ou no controle que começou", () => {
  assert.equal(canMoveFocus("body", "body", "botão"), true);
  assert.equal(canMoveFocus("botão", "body", "botão"), true);
  assert.equal(canMoveFocus(null, "body", "botão"), true);
  assert.equal(canMoveFocus("campo", "body", "botão"), false);
});
