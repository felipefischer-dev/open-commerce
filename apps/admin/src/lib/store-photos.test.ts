import assert from "node:assert/strict";
import { test } from "node:test";
import { StoreImageSlot } from "@open-commerce/shared";
import { makePhoto, makeStore } from "@/lib/store.fixture";
import { mergePhoto, mergeSaved } from "@/lib/store-photos";

test("da resposta de uma foto só entra a foto daquele lugar", () => {
  const current = makeStore({ revision: 4, cover: makePhoto("capa") });
  const response = makeStore({
    name: "Nome de outra aba",
    revision: 5,
    logo: makePhoto("logo"),
    cover: null,
  });
  assert.deepEqual(mergePhoto(current, response, StoreImageSlot.LOGO), {
    ...current,
    logo: makePhoto("logo"),
  });
});

test("envios em lugares diferentes não se apagam, em qualquer ordem", () => {
  const start = makeStore();
  // A resposta do logo foi lida antes de a capa entrar.
  const logo = makeStore({ logo: makePhoto("logo") });
  const cover = makeStore({
    logo: makePhoto("logo"),
    cover: makePhoto("capa"),
  });
  const coverLast = mergePhoto(
    mergePhoto(start, logo, StoreImageSlot.LOGO),
    cover,
    StoreImageSlot.COVER,
  );
  const logoLast = mergePhoto(
    mergePhoto(start, cover, StoreImageSlot.COVER),
    logo,
    StoreImageSlot.LOGO,
  );
  assert.deepEqual(coverLast, cover);
  assert.deepEqual(logoLast, cover);
});

test("remover tira só a foto pedida", () => {
  const current = makeStore({
    cover: makePhoto("capa"),
    aboutPhoto: makePhoto("historia"),
  });
  const merged = mergePhoto(current, makeStore(), StoreImageSlot.ABOUT);
  assert.equal(merged.aboutPhoto, null);
  assert.deepEqual(merged.cover, makePhoto("capa"));
});

test("salvar traz os dados novos e mantém as fotos da tela", () => {
  const current = makeStore({ revision: 4, cover: makePhoto("nova") });
  const saved = makeStore({
    name: "Nome novo",
    revision: 5,
    cover: makePhoto("antiga"),
  });
  assert.deepEqual(mergeSaved(current, saved), {
    ...saved,
    cover: makePhoto("nova"),
  });
});

test("sem nada no cache, vale a resposta", () => {
  const response = makeStore({ logo: makePhoto("logo") });
  assert.equal(mergeSaved(undefined, response), response);
  assert.equal(mergePhoto(undefined, response, StoreImageSlot.LOGO), response);
});
