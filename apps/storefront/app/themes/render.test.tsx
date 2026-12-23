import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { STORE_THEME_LABELS, StoreTheme } from "@open-commerce/shared";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import type { HomeData } from "@/lib/home";
import type { Store } from "@/lib/types";
import About from "@/routes/about";
import Home from "@/routes/home";
import ProductPage from "@/routes/product";
import Products from "@/routes/products";
import Returns from "@/routes/returns";
import {
  bareProduct,
  bareStore,
  fullStore,
  image,
  item,
  items,
} from "@/testing/fixtures";

/** Página completa, como o servidor a entrega. */
function render(
  store: Store,
  // Cada rota tem o seu tipo de propriedades; aqui só importa o dado do loader.
  Page: ComponentType<never>,
  loaderData: unknown = null,
): string {
  const Content = Page as unknown as ComponentType<{ loaderData: unknown }>;
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => store,
      Component: () => (
        <>
          <StoreHeader />
          <Content loaderData={loaderData} />
          <StoreFooter />
        </>
      ),
    },
  ]);
  return renderToString(
    <Stub hydrationData={{ loaderData: { root: store } }} />,
  );
}

function home(count: number): HomeData {
  return { items: items(count), total: count };
}

function headings(html: string): string[] {
  return [...html.matchAll(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gs)].map(([, inner]) =>
    (inner ?? "").replace(/<[^>]+>/g, "").trim(),
  );
}

function checkPage(html: string): void {
  assert.equal(html.match(/<h1[ >]/g)?.length, 1, "um h1");
  assert.ok(
    headings(html).every((text) => text !== ""),
    "sem título vazio",
  );
  assert.doesNotMatch(html, /Sem foto|undefined|\[object/);
}

for (const theme of Object.values(StoreTheme)) {
  describe(`tema ${STORE_THEME_LABELS[theme]}`, () => {
    const full = fullStore(theme);
    const bare = bareStore(theme);

    test("a página inicial se sustenta de 0 a 12 produtos", () => {
      for (const count of [0, 1, 2, 3, 4, 5, 8, 12]) {
        for (const store of [full, bare]) {
          checkPage(render(store, Home, home(count)));
        }
      }
    });

    test("quem vende aparece no rodapé", () => {
      const footer = render(full, Home, home(3)).split("<footer")[1] ?? "";
      assert.match(footer, /Lia Souza Costura ME/);
      assert.match(footer, /CNPJ 11\.222\.333\/0001-81/);
      assert.match(footer, /Rua das Flores, 10/);
      const simple = render(bare, Home, home(3)).split("<footer")[1] ?? "";
      assert.match(simple, /Loja da Lia/);
      assert.doesNotMatch(simple, /CPF|CNPJ/);
    });

    test("sem os campos opcionais, as seções somem", () => {
      const html = render(bare, Home, home(3));
      assert.doesNotMatch(html, /Sobre a loja|Contato|Pagamento|Frete/);
      assert.match(html, /7 dias para desistir/);
    });

    test("sem produtos, avisa e não mostra botão", () => {
      const html = render(full, Home, home(0));
      assert.match(html, /Costura sob medida/);
      assert.match(html, /ainda não estão à venda/);
      assert.doesNotMatch(html, /Ver os produtos/);
    });

    test("na lista, produto sem foto mostra o nome uma vez só", () => {
      const html = render(full, Products, {
        items: [item("x", null), ...items(4)],
        page: 1,
        pageCount: 1,
        total: 5,
      });
      checkPage(html);
      assert.equal(html.split("Produto x").length - 1, 1);
      assert.match(html, /5 produtos/);
    });

    test("a página do produto funciona cheia e vazia", () => {
      const empty = render(bare, ProductPage, bareProduct());
      checkPage(empty);
      assert.match(empty, /Combinados com a loja antes de fechar o pedido/);
      assert.doesNotMatch(empty, /Ficha|Descrição|Outros produtos/);
      const complete = render(full, ProductPage, {
        ...bareProduct(),
        summary: "Algodão",
        description: "Malha grossa.",
        specs: [{ name: "Peso", value: "200 g" }],
        images: [image(1200, 1200), image(800, 1200)],
        related: items(4),
      });
      checkPage(complete);
      assert.match(complete, /Pedir.*pelo WhatsApp/s);
      assert.match(complete, /Ficha.*Outros produtos da loja/s);
    });

    test("sobre e trocas", () => {
      checkPage(render(full, About, { about: full.about }));
      checkPage(render(full, Returns));
      const returns = render(bare, Returns);
      checkPage(returns);
      assert.match(returns, /desistir em até 7 dias/);
      assert.doesNotMatch(returns, /Política da loja|avise a loja/);
    });
  });
}
