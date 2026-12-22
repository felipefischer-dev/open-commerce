import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Loja em preparação" },
    { name: "description", content: "Esta loja ainda está sendo preparada." },
    // Sai quando a vitrine existir, para o Google não guardar esta página.
    { name: "robots", content: "noindex" },
  ];
}

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-prose flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold text-balance">
        Estamos preparando a loja
      </h1>
      <p className="mt-3 text-lg text-muted-foreground">
        Os produtos ainda não estão à venda. Volte em breve.
      </p>
    </main>
  );
}
