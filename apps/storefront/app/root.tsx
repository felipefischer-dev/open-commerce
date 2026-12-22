import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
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

export default function Root() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="mx-auto flex min-h-dvh max-w-prose flex-col justify-center px-6">
      <title>{notFound ? "Página não encontrada" : "Erro na loja"}</title>
      <h1 className="text-3xl font-semibold">
        {notFound ? "Página não encontrada" : "A página não carregou"}
      </h1>
      <p className="mt-3 text-lg text-muted-foreground">
        {notFound
          ? "O endereço pode ter mudado."
          : "Atualize a página em alguns instantes."}
      </p>
      <a href="/" className="mt-6 underline underline-offset-4">
        Ir para o início
      </a>
    </main>
  );
}
