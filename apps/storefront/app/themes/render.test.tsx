import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  CartItemStatus,
  DeliveryMethod,
  OrderStatus,
  STORE_THEME_LABELS,
  StoreTheme,
  TestimonialSource,
} from "@open-commerce/shared";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { CartLine } from "@/components/cart-line";
import { CartSummary } from "@/components/cart-summary";
import { CheckoutDelivery } from "@/components/checkout-delivery";
import { CheckoutReview } from "@/components/checkout-review";
import { OrderView } from "@/components/order-view";
import { ProductGrid, rowMax } from "@/components/product-grid";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import type { QuoteResult } from "@/hooks/use-quote";
import { EMPTY_FORM } from "@/lib/checkout-form";
import { deliveryDeadline } from "@/lib/delivery-texts";
import type { HomeData } from "@/lib/home";
import type {
  CatalogImage,
  CheckoutQuote,
  DeliveryOption,
  Order,
  QuotedItem,
  Store,
  Testimonial,
} from "@/lib/types";
import routes from "@/routes";
import About from "@/routes/about";
import CartPage from "@/routes/cart";
import CheckoutPage from "@/routes/checkout";
import Home from "@/routes/home";
import ProductPage from "@/routes/product";
import Products from "@/routes/products";
import Returns from "@/routes/returns";
import {
  bareProduct,
  bareStore,
  deliveryOption,
  EXPIRES_AT,
  fullStore,
  image,
  item,
  items,
  orderOf,
  quoted,
  quoteOf,
  TOKEN,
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

    test("finalizar sai do servidor sem dizer que o carrinho está vazio", () => {
      const html = render(full, CheckoutPage, null, true);
      checkPage(html);
      assert.match(html, /<meta name="robots" content="noindex"/);
      assert.match(html, /Abrindo o carrinho/);
      assert.doesNotMatch(html, /está vazio/);
      assert.match(html, /<noscript>.*ative o JavaScript.*WhatsApp/s);
    });

    const review = (
      quote: CheckoutQuote,
      option: DeliveryOption | null,
      failure: string | null = null,
      changes: string[] = [],
      doubt = false,
      unlike = false,
    ) =>
      words(
        main(
          render(full, () => (
            <CheckoutReview
              quote={quote}
              option={option}
              changes={changes}
              busy={false}
              sending={false}
              failure={failure}
              doubt={doubt}
              unlike={unlike}
            />
          )),
        ),
      );

    test("a revisão só fecha o total com a entrega escolhida", () => {
      const quote = quoteOf([quoted("1")]);
      const open = review(quote, null);
      assert.match(open, /Entrega Escolha a forma de entrega/);
      assert.doesNotMatch(open, /\bTotal R\$/);
      const chosen = review(quote, deliveryOption());
      assert.match(chosen, /Entrega R\$ 27,48 Total R\$ 87,38/);
      assert.match(chosen, /Quem vende.*Lia Souza Costura ME/);
      assert.match(chosen, /7 dias para desistir.*Como desistir/);
      assert.match(chosen, /Fazer pedido e pagar.*abre no Mercado Pago/);
      const arranged = review(quote, deliveryOption({ priceCents: null }));
      assert.match(
        arranged,
        /Entrega A combinar com a loja Total sem a entrega R\$ 59,90/,
      );
    });

    test("a revisão mostra a falha e o preço que mudou junto do botão", () => {
      const quote = quoteOf([quoted("1")]);
      const text = review(quote, null, "O preço mudou.", ["De 1 para 2."]);
      assert.match(text, /O preço mudou\. .*De 1 para 2\. Fazer pedido/);
    });

    test("um envio sem resposta é lembrado perto do botão, sem impedir", () => {
      const quote = quoteOf([quoted("1")]);
      const text = review(quote, deliveryOption(), null, [], true);
      assert.match(text, /pode ter criado um pedido.*Fazer pedido e pagar/);
      assert.doesNotMatch(text, /dados diferentes/);
      const other = review(quote, deliveryOption(), null, [], true, true);
      assert.match(other, /um pedido\. Com dados diferentes, .* Confira o seu/);
      assert.doesNotMatch(review(quote, deliveryOption()), /pode ter criado/);
    });

    test("com um item esgotado, o botão dá lugar à saída", () => {
      const gone = quoted("2", { status: CartItemStatus.UNAVAILABLE });
      const quote = quoteOf([quoted("1"), gone]);
      const text = review(quote, deliveryOption());
      assert.match(text, /Produto 2: indisponível\. Voltar ao carrinho/);
      assert.doesNotMatch(text, /Fazer pedido|\bTotal R\$/);
    });

    const delivery = (quote: CheckoutQuote, known = true) => {
      const destination = known ? CURITIBA : null;
      const form = { ...EMPTY_FORM, destination };
      return words(
        main(
          render(full, () => (
            <CheckoutDelivery
              locked={false}
              form={known ? { ...form, postalCode: "80010-000" } : form}
              errors={{}}
              lookup={{ searching: false, notice: null, type: () => {} }}
              result={result({ quote, destination })}
              option={null}
              change={null}
              message="Lista"
              onCity={() => {}}
              onState={() => {}}
              onLeave={() => {}}
              onChoose={() => {}}
            />
          )),
        ),
      );
    };

    test("as entregas têm preço, prazo e o que falta combinar", () => {
      const pac = deliveryOption();
      const arranged = deliveryOption({
        id: "courier_arranged",
        method: DeliveryMethod.COURIER_ARRANGED,
        priceCents: null,
        days: null,
      });
      const quote = quoteOf([quoted("1")], {
        deliveryOptions: [pac, arranged],
      });
      const text = delivery(quote);
      assert.ok(text.includes(deliveryDeadline(pac, quote.productionDays)));
      assert.match(text, /Correios PAC R\$ 27,48/);
      assert.match(text, /A combinar.*não entra no total/);
      assert.match(delivery(quoteOf([quoted("1")]), false), /Informe o CEP/);
      const none = delivery(quoteOf([quoted("1")]));
      assert.match(none, /Nenhuma entrega .* Combinar pelo WhatsApp/);
      const failed = delivery(quoteOf([quoted("1")], { carrierFailed: true }));
      assert.match(failed, /Não deu para calcular o frete.*Tentar de novo/);
      assert.doesNotMatch(failed, /Nenhuma entrega/);
    });

    const view = (
      order: Order,
      { now = Date.parse(EXPIRES_AT) - 1, returned = false } = {},
    ) =>
      main(
        render(full, () => (
          <OrderView
            token={TOKEN}
            order={order}
            now={now}
            returned={returned}
            onRefresh={() => {}}
          />
        )),
      );

    test("o pedido só oferece pagamento enquanto dá para pagar", () => {
      for (const status of Object.values(OrderStatus)) {
        const text = words(view(orderOf({ status })));
        assert.equal(
          /Pagar agora/.test(text),
          status === OrderStatus.AWAITING_PAYMENT,
          status,
        );
        assert.match(text, /Total R\$ 147,28/);
        assert.match(text, /Rua XV de Novembro, 1505, Apto 82/);
        assert.match(text, /Guarde o link desta página/);
      }
      const expired = view(orderOf(), { now: Date.parse(EXPIRES_AT) });
      assert.doesNotMatch(expired, /Pagar agora/);
    });

    test("o direito de desistir aparece, menos no pedido cancelado", () => {
      for (const status of Object.values(OrderStatus)) {
        const shown = /desistir em até 7 dias/.test(view(orderOf({ status })));
        assert.equal(shown, status !== OrderStatus.CANCELED, status);
      }
    });

    test("quem volta do Mercado Pago lê que a confirmação está a caminho", () => {
      const hint = /Se você já pagou, a confirmação aparece aqui/;
      assert.match(view(orderOf(), { returned: true }), hint);
      assert.doesNotMatch(view(orderOf()), hint);
      const paid = orderOf({ status: OrderStatus.PAID });
      assert.doesNotMatch(view(paid, { returned: true }), hint);
    });

    test("sem JavaScript, o pagamento só tem link quando é seguro", () => {
      const link = (paymentUrl: string) => view(orderOf({ paymentUrl }));
      const safe = "https://www.mercadopago.com.br/pagar";
      assert.ok(link(safe).includes(`<a href="${safe}"`));
      assert.doesNotMatch(link("javascript:alert(1)"), /javascript:/);
    });

    test("a entrega combinada vira o próximo passo depois de paga", () => {
      const arranged = {
        method: DeliveryMethod.COURIER_ARRANGED,
        name: "Entrega combinada",
        description: "",
        days: null,
      };
      const order = orderOf({ delivery: arranged, deliveryCents: null });
      const paid = view({ ...order, status: OrderStatus.PAID });
      assert.match(words(paid), /Combinar a entrega pelo WhatsApp/);
      assert.ok(paid.includes(encodeURIComponent("pedido 1001")));
      assert.match(words(paid), /Total sem a entrega R\$ 147,28/);
      const done = view({ ...order, status: OrderStatus.DELIVERED });
      assert.doesNotMatch(done, /Combinar a entrega/);
    });

    test("rastreio e local de retirada aparecem quando importam", () => {
      const sent = { status: OrderStatus.SHIPPED, trackingCode: "AA123BR" };
      assert.match(words(view(orderOf(sent))), /Código de rastreio: AA123BR/);
      const pickup = orderOf({
        status: OrderStatus.READY,
        address: null,
        delivery: {
          method: DeliveryMethod.PICKUP,
          name: "",
          description: "Rua da Loja, 1",
          days: 1,
        },
      });
      const status = view(pickup).split("Itens</h2>")[0] ?? "";
      assert.match(status, /Pronto para retirada.*Rua da Loja, 1/s);
    });
  });
}
