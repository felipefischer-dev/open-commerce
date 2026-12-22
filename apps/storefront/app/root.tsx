import { storeStyle } from "@open-commerce/shared";
import type { CSSProperties } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import { useStore } from "@/lib/store";
import { StoreRequests } from "@/requests/store.requests.server";
import type { Route } from "./+types/root";
import "./app.css";

export async function loader() {
  return StoreRequests.readStore();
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
        <meta name="theme-color" content={colors.background} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-dvh flex-col">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StoreHeader />
      <main className="grow">{children}</main>
      <StoreFooter />
    </>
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

  return (
    <Shell>
      <div className="page max-w-prose py-24">
        <title>{notFound ? "Página não encontrada" : "Erro na loja"}</title>
        <h1 className="font-display text-3xl font-semibold">
          {notFound ? "Página não encontrada" : "A página não carregou"}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          {notFound
            ? "O endereço pode ter mudado, ou o produto saiu da loja."
            : "Atualize a página em alguns instantes."}
        </p>
        <a
          href="/"
          className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Ver os produtos
        </a>
      </div>
    </Shell>
  );
}
