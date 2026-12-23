import { StoreTheme, storeStyle } from "@open-commerce/shared";
import type { CSSProperties } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunctionArgs,
  useLocation,
} from "react-router";
import { OrderUnavailable } from "@/components/order-unavailable";
import { PageTitle } from "@/components/page-title";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import { DISPLAY_FONT_FILES } from "@/lib/fonts";
import { useStore } from "@/lib/store";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import { StoreRequests } from "@/requests/store.requests.server";
import type { Route } from "./+types/root";
import "./app.css";

export async function loader({ request }: Route.LoaderArgs) {
  const [store, checkoutEnabled] = await Promise.all([
    StoreRequests.readStore(),
    CheckoutRequests.isEnabled(request),
  ]);
  return { store, checkoutEnabled };
}

/** Trocar de variação ou de página não muda os dados da loja. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { theme, colors } = useStore();
  return (
    <html
      lang="pt-BR"
      data-theme={theme}
      style={storeStyle(theme, colors) as CSSProperties}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="theme-color"
          content={
            theme === StoreTheme.LABEL ? colors.primary : colors.background
          }
        />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* No Vite de desenvolvimento o endereço difere do que está no CSS. */}
        {import.meta.env.PROD ? (
          <link
            rel="preload"
            as="font"
            type="font/woff2"
            href={DISPLAY_FONT_FILES[theme]}
            crossOrigin="anonymous"
          />
        ) : null}
        {/* Sem JavaScript, o que depende dele daria um botão que não responde. */}
        <noscript>
          <style>{".needs-js{display:none!important}"}</style>
        </noscript>
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    // Contêiner medido: as margens de --gutter saem da largura dele.
    <div className="@container flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="btn absolute top-2 left-2 z-20 -translate-y-24 focus:translate-y-0"
      >
        Ir para o conteúdo
      </a>
      <StoreHeader />
      <main
        id="conteudo"
        tabIndex={-1}
        className="grow pb-16 outline-none lg:pb-24"
      >
        {children}
      </main>
      <StoreFooter />
    </div>
  );
}

export default function Root() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const { pathname } = useLocation();

  // Com a API fora, nem a loja abre, e o erro chega aqui antes do pedido.
  const isOrder = pathname.startsWith("/pedido/");
  if (!notFound && isOrder) {
    return (
      <Shell>
        <title>Pedido</title>
        <OrderUnavailable />
      </Shell>
    );
  }

  return (
    <Shell>
      <title>{notFound ? "Página não encontrada" : "Erro na loja"}</title>
      <PageTitle
        title={notFound ? "Página não encontrada" : "A página não carregou"}
      />
      <div className="px-(--gutter) pt-4 label:pt-8">
        <p className="max-w-prose text-lg text-muted-foreground">
          {!notFound
            ? "Atualize a página em alguns instantes."
            : isOrder
              ? "Confira se o link do pedido está completo, como você recebeu."
              : "O endereço pode ter mudado, ou o produto saiu da loja."}
        </p>
        {/* Página inteira: depois de um erro, a navegação interna pode falhar. */}
        <a href="/produtos" className="mt-7 btn">
          Ver os produtos
        </a>
      </div>
    </Shell>
  );
}
