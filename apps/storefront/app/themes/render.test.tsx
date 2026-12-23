import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  CartItemStatus,
  DeliveryMethod,
  STORE_THEME_LABELS,
  StoreTheme,
  TestimonialSource,
} from "@open-commerce/shared";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { CartLine } from "@/components/cart-line";
import { CartSummary } from "@/components/cart-summary";
import { ProductGrid, rowMax } from "@/components/product-grid";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import type { QuoteResult } from "@/hooks/use-quote";
import type { HomeData } from "@/lib/home";
import type { CatalogImage, QuotedItem, Store, Testimonial } from "@/lib/types";
import routes from "@/routes";
import About from "@/routes/about";
import CartPage from "@/routes/cart";
import Home from "@/routes/home";
import ProductPage from "@/routes/product";
import Products from "@/routes/products";
import Returns from "@/routes/returns";
import {
  bareProduct,
  bareStore,
  deliveryOption,
  fullStore,
  image,
  item,
  items,
  quoted,
  quoteOf,
  testimonial,
  testimonials,
} from "@/testing/fixtures";

/** Página completa, como o servidor a entrega. */
function render(
  store: Store,
  // Cada rota tem o seu tipo de propriedades; aqui só importa o dado do loader.
  Page: ComponentType<never>,
  loaderData: unknown = null,
  checkoutEnabled = false,
): string {
  const root = { store, checkoutEnabled };
  const Content = Page as unknown as ComponentType<{ loaderData: unknown }>;
  const Stub = createRoutesStub([
    {
      id: "root",
      path: "/",
      loader: () => root,
      Component: () => (
        <>
          <StoreHeader />
          <Content loaderData={loaderData} />
          <StoreFooter />
        </>
      ),
    },
  ]);
  return renderToString(<Stub hydrationData={{ loaderData: { root } }} />);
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

/** O texto da página, sem marcas e com espaço comum. */
function words(html: string): string {
  return html
    .replaceAll("<!-- -->", "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|\s+/g, " ")
    .trim();
}

function result(changes: Partial<QuoteResult> = {}): QuoteResult {
  return {
    quote: null,
    destination: null,
    loading: false,
    error: null,
    retry: () => {},
    ...changes,
  };
}

const CURITIBA = { postalCode: "80010000", city: "Curitiba", state: "PR" };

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

    test("com a venda pelo site, o carrinho está no cabeçalho e no produto", () => {
      const html = render(full, ProductPage, bareProduct(), true);
      checkPage(html);
      const [header = ""] = html.split("</header>");
      assert.match(header, /href="\/carrinho"/);
      // Fora do menu, que no celular começa fechado.
      assert.ok(header.indexOf('"/carrinho"') < header.indexOf("<details"));
      const text = words(main(html));
      assert.match(text, /CEP de entrega.*Adicionar ao carrinho/);
      assert.match(text, /Tirar dúvida pelo WhatsApp/);
      assert.doesNotMatch(text, /Pedir/);
      assert.match(html, /<noscript>.*ative o JavaScript/s);
    });

    test("sem a venda pelo site, não há carrinho em lugar nenhum", () => {
      for (const [Page, data] of [
        [ProductPage, bareProduct()],
        [Home, home(3)],
      ] as const) {
        const html = render(full, Page as ComponentType<never>, data);
        assert.doesNotMatch(html, /carrinho|CEP|Mercado Pago/i);
      }
      const page = words(render(full, ProductPage, bareProduct()));
      assert.match(page, /Pedir pelo WhatsApp/);
    });

    test("produto esgotado continua com a pergunta para a loja", () => {
      const product = bareProduct();
      const variants = product.variants.map((variant) => ({
        ...variant,
        available: false,
      }));
      const text = words(
        main(render(full, ProductPage, { ...product, variants }, true)),
      );
      assert.match(text, /Perguntar quando volta pelo WhatsApp/);
      assert.doesNotMatch(text, /Adicionar ao carrinho|Calcular entrega/);
    });

    test("pagamento e frete do site só com ele ligado, e o texto da loja vence", () => {
      const rows = (store: Store, enabled: boolean) =>
        terms(render(store, ProductPage, bareProduct(), enabled)).slice(0, 2);
      assert.deepEqual(rows(bare, true), [
        "PagamentoPix ou cartão, pelo Mercado Pago",
        "FreteVeja as opções pelo CEP, antes de pagar",
      ]);
      assert.deepEqual(rows(full, true), [
        "PagamentoPix ou cartão",
        "FreteCorreios",
      ]);
      const facts = (enabled: boolean) =>
        words(render(bare, Home, home(3), enabled));
      assert.match(facts(true), /Pagamento Pix ou cartão, pelo Mercado Pago/);
      assert.match(
        facts(true),
        /Frete Veja as opções pelo CEP, antes de pagar/,
      );
      assert.doesNotMatch(facts(false), /Pagamento|Frete/);
    });

    test("o carrinho sai do servidor sem dizer que está vazio", () => {
      const html = render(full, CartPage, null, true);
      checkPage(html);
      assert.match(html, /<meta name="robots" content="noindex"/);
      assert.match(html, /Abrindo o carrinho/);
      assert.doesNotMatch(html, /está vazio/);
      assert.match(html, /<noscript>.*precisa do JavaScript.*WhatsApp/s);
    });

    const line = (
      item: QuotedItem,
      known: QuotedItem | undefined = item,
      outdated = false,
    ) =>
      words(
        main(
          render(full, () => (
            <CartLine
              item={item}
              known={known}
              outdated={outdated}
              onRemove={() => {}}
            />
          )),
        ),
      );

    test("cada situação do item tem o seu recado", () => {
      const fine = line(quoted("1", { quantity: 3 }));
      assert.match(fine, /R\$ 59,90 cada.*Total do item: R\$ 179,70/);
      assert.doesNotMatch(fine, /Só há|Indisponível/);
      const few = line(
        quoted("1", {
          quantity: 5,
          status: CartItemStatus.NOT_ENOUGH,
          maxQuantity: 2,
        }),
      );
      assert.match(few, /Só há 2\. Usar 2/);
      assert.doesNotMatch(few, /Total do item/);
      const gone = line(
        quoted("1", {
          name: "",
          unitPriceCents: 0,
          status: CartItemStatus.UNAVAILABLE,
        }),
      );
      assert.match(gone, /Produto que saiu da loja Indisponível\./);
      assert.doesNotMatch(gone, /R\$/);
    });

    test("depois de uma falha, o item não mostra o total de outra quantidade", () => {
      const old = quoted("1");
      const failed = line({ ...old, quantity: 2 }, old, true);
      assert.match(failed, /R\$ 59,90 cada/);
      assert.doesNotMatch(failed, /Total do item/);
      const html = (outdated: boolean) =>
        words(
          render(full, () => (
            <CartLine
              item={old}
              known={undefined}
              outdated={outdated}
              onRemove={() => {}}
            />
          )),
        );
      assert.match(html(false), /Conferindo o item…/);
      assert.doesNotMatch(html(true), /Conferindo/);
    });

    const summary = (
      items: QuotedItem[],
      state: Partial<QuoteResult>,
      { store = full, checkoutEnabled = true } = {},
    ) =>
      main(
        render(
          store,
          () => <CartSummary cart={items} result={result(state)} />,
          null,
          checkoutEnabled,
        ),
      );

    const pickup = deliveryOption({
      id: "pickup",
      method: DeliveryMethod.PICKUP,
      name: "Retirada na loja",
      priceCents: 0,
      days: 0,
    });
    const few = quoted("2", {
      quantity: 8,
      status: CartItemStatus.NOT_ENOUGH,
      maxQuantity: 3,
    });

    test("sem item para calcular, o resumo não diz que a loja não entrega", () => {
      for (const deliveryOptions of [[], [pickup]]) {
        const quote = quoteOf([few], { subtotalCents: 0, deliveryOptions });
        const state = { destination: CURITIBA, quote };
        const text = words(summary([few], state));
        assert.match(text, /Entrega Calculada pelo CEP/);
        assert.match(text, /não dá para calcular a entrega/);
        // Depois de "Usar 3", até a resposta chegar.
        const adjusted = { ...few, quantity: 3 };
        const loading = words(summary([adjusted], { ...state, loading: true }));
        assert.match(loading, /Calculando….*Entrega Calculada pelo CEP/);
        for (const each of [text, loading]) {
          assert.doesNotMatch(
            each,
            /Sem entrega|Só retirada|Nenhuma entrega|Subtotal|R\$|Retirada/,
          );
        }
      }
    });

    test("enquanto calcula, não diz que nenhuma entrega atende", () => {
      const item = quoted("1");
      const quote = quoteOf([item]);
      const state = { destination: CURITIBA, quote, loading: true };
      assert.doesNotMatch(words(summary([item], state)), /Nenhuma entrega/);
    });

    test("os valores dizem quando deixam um item de fora", () => {
      const item = quoted("1");
      const text = (...others: QuotedItem[]) => {
        const all = [item, ...others];
        return words(summary(all, { quote: quoteOf(all) }));
      };
      assert.doesNotMatch(text(), /Valores sem/);
      assert.match(text(few), /\(1 item\).*Valores sem o item com problema\./);
      const gone = quoted("3", { status: CartItemStatus.UNAVAILABLE });
      assert.match(text(few, gone), /Valores sem os 2 itens com problema\./);
    });

    test("depois de uma falha, os valores de outro carrinho somem", () => {
      const old = quoted("1");
      const quote = quoteOf([old], { deliveryOptions: [deliveryOption()] });
      const state = { destination: CURITIBA, quote };
      const carts = [
        [{ ...old, quantity: 2 }],
        [old, quoted("2")],
        [quoted("2")],
      ];
      for (const cart of carts) {
        const failed = words(summary(cart, { ...state, error: "Caiu." }));
        assert.match(
          failed,
          /Não deu para atualizar os valores\. Tentar de novo/,
        );
        assert.doesNotMatch(failed, /Subtotal|R\$|podem ter mudado/);
        const loading = words(summary(cart, { ...state, loading: true }));
        assert.match(loading, /Subtotal \(1 item\) R\$ 59,90/);
      }
      const same = words(summary([old], { ...state, error: "Caiu." }));
      assert.match(same, /Subtotal \(1 item\).*podem ter mudado/);
      // O CEP guardado agora é outro (aqui, nenhum): o frete não é dele.
      assert.match(same, /Entrega Calculada pelo CEP/);
      const off = { ...state, quote: { ...quote, enabled: false } };
      assert.doesNotMatch(
        words(summary([{ ...old, quantity: 2 }], { ...off, error: "Caiu." })),
        /Subtotal/,
      );
    });

    test("item já ajustado não bloqueia, com ou sem a nova conferência", () => {
      const quote = quoteOf([few]);
      for (const state of [{ error: "Caiu." }, { loading: true }]) {
        const at = (quantity: number) =>
          words(summary([{ ...few, quantity }], { quote, ...state }));
        assert.doesNotMatch(at(3), /item com problema/);
        assert.match(at(4), /item com problema/);
      }
    });

    test("só com entrega combinada, não promete o total antes de pagar", () => {
      const item = quoted("1");
      const arranged = deliveryOption({
        id: "courier_arranged",
        method: DeliveryMethod.COURIER_ARRANGED,
        name: "Entrega combinada pelo WhatsApp",
        priceCents: null,
        days: null,
      });
      const text = (deliveryOptions: (typeof arranged)[]) =>
        words(
          summary([item], {
            destination: CURITIBA,
            quote: quoteOf([item], { deliveryOptions }),
          }),
        );
      assert.match(text([arranged]), /combinada e paga à parte/);
      assert.doesNotMatch(text([arranged]), /vê o total antes de pagar/);
      for (const options of [[], [arranged, pickup]]) {
        assert.match(text(options), /Você escolhe a entrega antes de pagar\./);
        assert.doesNotMatch(text(options), /vê o total/);
      }
    });

    test("no carrinho, pagamento e frete seguem o orçamento, e não a raiz", () => {
      const item = quoted("1");
      const html = summary(
        [item],
        { quote: quoteOf([item]) },
        { store: bare, checkoutEnabled: false },
      );
      assert.match(words(html), /Pagamento Pix ou cartão, pelo Mercado Pago/);
      assert.doesNotMatch(words(html), /Combinados com a loja/);
    });

    test("o resumo mostra a entrega, e nunca um total fechado", () => {
      const item = quoted("1");
      const before = summary([item], { quote: quoteOf([item]) });
      assert.match(words(before), /Entrega Calculada pelo CEP/);
      assert.match(before, /href="\/finalizar"/);
      assert.match(words(before), /Desistência 7 dias.*Lia Souza Costura ME/);
      const after = words(
        summary([item], {
          destination: CURITIBA,
          quote: quoteOf([item], {
            deliveryOptions: [pickup, deliveryOption()],
          }),
        }),
      );
      assert.match(after, /Entrega para 80010-000, Curitiba, PR/);
      assert.match(
        after,
        /Retirada na loja Grátis Pronto para retirar em até 3/,
      );
      assert.match(
        after,
        /R\$ 27,48 Envio em até 3 dias depois do pagamento\. Chega em até 7 dias úteis depois do envio/,
      );
      assert.match(after, /Subtotal \(1 item\) R\$ 59,90 Entrega R\$ 27,48/);
      assert.doesNotMatch(after, /\bTotal\b/);
    });

    test("item com problema bloqueia com um motivo à vista", () => {
      const item = quoted("1", { status: CartItemStatus.UNAVAILABLE });
      const quote = quoteOf([item]);
      assert.match(
        words(summary([item], { quote })),
        /Há um item com problema.*Finalizar compra/,
      );
      const fine = quoted("1");
      assert.doesNotMatch(
        words(summary([fine], { quote: quoteOf([fine]) })),
        /problema/,
      );
    });

    test("frete com falha, sem entrega e erro têm saída", () => {
      const item = quoted("1");
      const failed = words(
        summary([item], {
          destination: CURITIBA,
          quote: quoteOf([item], { carrierFailed: true }),
        }),
      );
      assert.match(failed, /Não deu para calcular o frete.*Tentar de novo/);
      assert.doesNotMatch(failed, /Nenhuma entrega/);
      const none = words(
        summary([item], { destination: CURITIBA, quote: quoteOf([item]) }),
      );
      assert.match(none, /Nenhuma entrega .* Combinar pelo WhatsApp/);
      const error = words(summary([item], { error: "Caiu." }));
      assert.match(error, /Caiu\..*continuam no carrinho.*Tentar de novo/);
    });

    test("venda desligada com itens: avisa e manda a lista para a loja", () => {
      const item = quoted("1", { quantity: 2, variantLabel: "Cor: Azul" });
      const html = summary([item], {
        quote: quoteOf([item], { enabled: false }),
      });
      assert.match(html, /não está fechando pedidos pelo site agora/);
      assert.doesNotMatch(html, /finalizar|CEP/i);
      const message = encodeURIComponent("2 × Produto 1 (Cor: Azul)");
      assert.ok(html.includes(message));
    });
  });
}
