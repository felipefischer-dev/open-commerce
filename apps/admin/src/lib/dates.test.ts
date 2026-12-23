import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDateTime } from "@/lib/dates";

test("a hora é a de São Paulo, em qualquer computador", () => {
  assert.equal(
    formatDateTime("2026-12-23T17:05:00.000Z"),
    "23/12/2026 às 14:05",
  );
});

test("perto da meia-noite o dia também é o de São Paulo", () => {
  assert.equal(
    formatDateTime("2027-01-01T02:30:00.000Z"),
    "31/12/2026 às 23:30",
  );
  assert.equal(
    formatDateTime("2027-01-01T03:00:00.000Z"),
    "01/01/2027 às 00:00",
  );
});
