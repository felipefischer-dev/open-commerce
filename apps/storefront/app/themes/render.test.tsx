import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  STORE_THEME_LABELS,
  StoreTheme,
  TestimonialSource,
} from "@open-commerce/shared";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { ProductGrid, rowMax } from "@/components/product-grid";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import type { HomeData } from "@/lib/home";
import type { CatalogImage, Store, Testimonial } from "@/lib/types";
import routes from "@/routes";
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
  testimonial,
  testimonials,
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

function home(count: number, received: Testimonial[] = []): HomeData {
  return { items: items(count), total: count, testimonials: received };
}

function main(html: string): string {
  return html.split("</header>")[1]?.split("<footer")[0] ?? "";
}

/** Só um item da compra, sem as marcas: "PagamentoPix". */
function terms(html: string): string[] {
  return [...html.matchAll(/<dt.*?<\/dd>/gs)].map(([row]) =>
    row.replace(/<[^>]+>/g, ""),
  );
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

/** O que só a página inicial de cada tema tem. */
const STRUCTURE: Record<StoreTheme, (html: string) => boolean> = {
  // O combinado vem antes dos produtos.
  [StoreTheme.SHOWCASE]: (html) =>
    html.indexOf("7 dias para desistir") < html.indexOf(">Produtos</h2>"),
  // Os primeiros produtos ganham uma faixa cada.
  [StoreTheme.WORKBENCH]: (html) => html.split("<article").length - 1 === 2,
  // Produtos em grade e o combinado no fim.
  [StoreTheme.LABEL]: (html) =>
    !html.includes("<article") &&
    html.indexOf("7 dias para desistir") > html.indexOf("Sobre a loja</h2>"),
};

test("cada tema monta a sua página inicial, e não a de outro", () => {
  for (const theme of Object.values(StoreTheme)) {
    const html = main(render(fullStore(theme), Home, home(6)));
    const matches = Object.values(StoreTheme).filter((other) =>
      STRUCTURE[other](html),
    );
    assert.deepEqual(matches, [theme]);
  }
});

test("os caminhos do menu e do rodapé existem", () => {
  const paths = routes.map((route) => `/${route.path ?? ""}`);
  const html = render(fullStore(), Home, home(3));
  const links = [...html.matchAll(/href="(\/[^"]*)"/g)]
    .map(([, path]) => path ?? "")
    .filter((path) => !path.startsWith("/produtos/"));
  for (const path of ["/sobre", "/trocas"]) assert.ok(links.includes(path));
  for (const path of links) assert.ok(paths.includes(path), path);
});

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

    test("os depoimentos vêm depois da história, por inteiro", () => {
      const text = `${"palavra ".repeat(60)}fim.`;
      const html = main(
        render(
          full,
          Home,
          home(3, [
            testimonial("b", {
              text,
              rating: 4,
              source: TestimonialSource.WHATSAPP,
              photo: image(300, 300),
            }),
            testimonial("a", { source: TestimonialSource.IN_PERSON }),
          ]),
        ),
      );
      checkPage(html);
      const [before = "", section = ""] = html.split(
        "Depoimentos de clientes</h2>",
      );
      assert.match(before, /Sobre a loja<\/h2>/);
      assert.match(section, /Mensagens que recebemos, escolhidas pela loja\./);
      assert.match(section, /Cliente b.*Cliente a/s);
      assert.ok(section.includes(text));
      assert.match(section, /Enviado pelo WhatsApp.*Dito pessoalmente/s);
      assert.match(section, /src="\/media\/300x300-sm\.webp"/);
      assert.deepEqual(section.match(/aria-label="Nota[^"]*"/g), [
        'aria-label="Nota 4 de 5"',
      ]);
      // Como comprar fecha a página; na Vitrine, já veio no começo.
      assert.equal(
        section.includes("7 dias para desistir"),
        theme !== StoreTheme.SHOWCASE,
      );
    });

    test("de 1 a 6 depoimentos, a página se sustenta", () => {
      for (let count = 1; count <= 6; count += 1) {
        for (const store of [full, bare]) {
          const html = render(store, Home, home(3, testimonials(count)));
          checkPage(html);
          assert.equal(html.split("<figure").length - 1, count);
          assert.doesNotMatch(html, /Nota \d/);
        }
      }
    });

    test("sem depoimentos ou sem produtos, a seção some", () => {
      for (const data of [home(3), home(0, testimonials(2))]) {
        const html = render(full, Home, data);
        checkPage(html);
        assert.doesNotMatch(html, /Depoimentos|Mensagens que recebemos/);
        assert.doesNotMatch(html, /<figure|<section[^>]*><\/section>/);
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

    test("sem pagamento ou frete, a página diz que é combinado", () => {
      const agreed = "Combinado com a loja antes de fechar o pedido.";
      const rows = (paymentInfo: string, shippingInfo: string) =>
        terms(
          render({ ...bare, paymentInfo, shippingInfo }, ProductPage, {
            ...bareProduct(),
          }),
        ).filter((row) => /^(Pagamento|Frete)/.test(row));
      assert.deepEqual(rows("Pix", ""), ["PagamentoPix", `Frete${agreed}`]);
      assert.deepEqual(rows("", "Correios"), [
        `Pagamento${agreed}`,
        "FreteCorreios",
      ]);
      assert.deepEqual(rows("", ""), [
        "Pagamento e freteCombinados com a loja antes de fechar o pedido.",
      ]);
    });

    test("loja sem nome não diz que quem vende é 'Loja'", () => {
      assert.match(render(bare, ProductPage, bareProduct()), /Quem vende/);
      const html = render({ ...bare, name: "" }, ProductPage, bareProduct());
      assert.doesNotMatch(html, /Quem vende/);
    });

    test("o produto único que abre a página mostra o prazo", () => {
      const single = { ...item("1"), soldOut: true };
      const html = render(bare, Home, { ...home(1), items: [single] });
      assert.match(main(html), /Esgotado/);
    });

    test("'Ver todos' só aparece quando há mais", () => {
      // Dois com foto e cinco no total: na Bancada não sobra grade.
      const more = render(full, Home, { ...home(2), total: 5 });
      assert.match(more, /Ver todos.*5 produtos/s);
      assert.doesNotMatch(render(full, Home, home(2)), /Ver todos/);
    });

    test("os outros produtos ocupam uma linha", () => {
      const html = render(full, ProductPage, {
        ...bareProduct(),
        related: items(8),
      });
      const cards = html.split("Outros produtos")[1]?.split("<footer")[0] ?? "";
      assert.equal(cards.split("<li").length - 1, rowMax(theme));
    });

    test("foto comum, em pé ou deitada, enche o espaço da grade", () => {
      for (const cover of [image(1520, 1000), image(800, 1200)]) {
        for (let count = 1; count <= 7; count += 1) {
          const list = items(count).map((entry) => ({ ...entry, cover }));
          const html = render(full, () => (
            <ProductGrid items={list} heading="h2" />
          ));
          assert.doesNotMatch(html, /object-contain/, String(count));
        }
      }
    });

    test("a etiqueta não fica entre o clique e o produto", () => {
      const card = (cover: CatalogImage | null) =>
        main(
          render(full, () => (
            <ProductGrid
              items={[{ ...item("x", cover), soldOut: true }]}
              heading="h2"
            />
          )),
        );
      assert.match(card(image(800, 800)), /<p class="[^"]*pointer-events-none/);
      const tile = card(null);
      assert.ok(tile.indexOf("Esgotado") < tile.indexOf("Produto x"));
      assert.doesNotMatch(tile, /<p class="[^"]*absolute/);
    });

    test("logo e fotos sem descrição têm nome", () => {
      const html = render({ ...full, logo: image(400, 100) }, ProductPage, {
        ...bareProduct(),
        images: [image(900, 900, "De frente"), image(901, 900)],
      });
      assert.match(html, /alt="Loja da Lia"/);
      assert.match(html, /alt="De frente"/);
      assert.match(html, /alt="Camiseta, foto 2"/);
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
