import assert from "node:assert/strict";
import { test } from "node:test";
import { maskUrl } from "./log-url.js";

test("tira a consulta e esconde o token e o CEP", () => {
  const cases: [string, string][] = [
    ["/store", "/store"],
    ["/orders?q=ana@example.com", "/orders"],
    ["/orders/123", "/orders/123"],
    ["/checkout/orders", "/checkout/orders"],
    ["/checkout/orders?x=1", "/checkout/orders"],
    ["/checkout/orders/TOKEN", "/checkout/orders/***"],
    ["/checkout/orders/TOKEN/", "/checkout/orders/***"],
    ["/checkout/orders/TOKEN/x?y=1", "/checkout/orders/***"],
    ["/checkout/orders/?TOKEN", "/checkout/orders/"],
    ["/checkout/address/80000-000", "/checkout/address/***"],
    ["//checkout//orders//TOKEN", "//checkout//orders//***"],
    ["/CHECKOUT/orders/TOKEN", "/CHECKOUT/orders/***"],
    ["/check%6Fut/orders%2fTOKEN%zz", "/checkout/orders/***"],
    ["/checkout/orders/%0ATOKEN%0A", "/checkout/orders/***"],
    [
      "http://loja.com/checkout/orders/TOKEN",
      "http://loja.com/checkout/orders/***",
    ],
  ];
  for (const [url, expected] of cases) assert.equal(maskUrl(url), expected);
});
