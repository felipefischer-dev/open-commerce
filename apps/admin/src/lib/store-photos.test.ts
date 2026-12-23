import assert from "node:assert/strict";
import { test } from "node:test";
import { StoreImageSlot } from "@open-commerce/shared";
import { makePhoto, makeStore } from "@/lib/store.fixture";
import {
  mergePhoto,
  mergeReload,
  mergeSaved,
  photoMessage,
  withoutPhoto,
} from "@/lib/store-photos";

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

test("recarregar traz a versão nova, mesmo com uma foto chegando no meio", () => {
  const before = makeStore({ revision: 4, aboutPhoto: makePhoto("historia") });
  const read = makeStore({
    name: "Nome de outra aba",
    revision: 5,
    logo: makePhoto("logo de outra aba"),
    aboutPhoto: makePhoto("historia"),
  });
  assert.equal(mergeReload(before, before, read), read);

  const uploaded = mergePhoto(
    before,
    makeStore({ cover: makePhoto("capa nova") }),
    StoreImageSlot.COVER,
  );
  assert.deepEqual(mergeReload(before, uploaded, read), {
    ...read,
    cover: makePhoto("capa nova"),
  });

  const removed = withoutPhoto(before, StoreImageSlot.ABOUT);
  assert.deepEqual(mergeReload(before, removed, read), {
    ...read,
    aboutPhoto: null,
  });
});

test("recarregar não desfaz um salvamento que terminou no meio", () => {
  const saved = makeStore({ name: "Salvo agora", revision: 6 });
  const read = makeStore({ revision: 5 });
  assert.equal(mergeReload(makeStore({ revision: 4 }), saved, read), saved);
  assert.equal(mergeReload(undefined, undefined, read), read);
});

test("foto que já não existe sai só do lugar dela", () => {
  const current = makeStore({
    logo: makePhoto("logo"),
    cover: makePhoto("capa"),
  });
  assert.deepEqual(withoutPhoto(current, StoreImageSlot.LOGO), {
    ...current,
    logo: null,
  });
});

test("foto trocada pede para conferir a descrição, se houver uma", () => {
  const sent = { busy: false, status: "Foto enviada.", unchecked: true };
  assert.equal(
    photoMessage(sent, "Bolsa azul"),
    "Foto trocada. Confira a descrição e salve.",
  );
  assert.equal(photoMessage(sent, " "), "Foto enviada.");
  assert.equal(
    photoMessage({ ...sent, unchecked: false }, "Bolsa azul"),
    "Foto enviada.",
  );
  assert.equal(
    photoMessage({ ...sent, busy: true, status: "Enviando…" }, "Bolsa azul"),
    "Enviando…",
  );
});
