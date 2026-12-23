import { LogOut } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { SessionDialog } from "@/components/session-dialog";
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/", label: "Início", end: true },
  { to: "/pedidos", label: "Pedidos", end: false },
  { to: "/produtos", label: "Produtos", end: false },
  { to: "/entregas", label: "Entregas", end: true },
  { to: "/loja", label: "Loja", end: true },
  { to: "/depoimentos", label: "Depoimentos", end: false },
  { to: "/conta", label: "Conta", end: true },
] as const;

/** O menu rola na horizontal quando não cabe: traz a seção atual para a vista. */
function useCurrentLinkInView() {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const section = `/${pathname.split("/")[1] ?? ""}`;

  useEffect(() => {
    const menu = nav.current;
    const link = menu?.querySelector<HTMLElement>(
      `a[href="${CSS.escape(section)}"]`,
    );
    if (!menu || !link) return;
    menu.scrollLeft =
      link.offsetLeft - (menu.clientWidth - link.offsetWidth) / 2;
  }, [section]);

  return nav;
}

export function AppShell({ user }: { user: User }) {
  const navigate = useNavigate();
  const nav = useCurrentLinkInView();
  const signOut = () => navigate("/sair", { replace: true });

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
          <p className="font-semibold">Painel da loja</p>
          <nav
            ref={nav}
            aria-label="Principal"
            className="relative order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:w-full sm:px-0 lg:order-none lg:w-auto"
          >
            {LINKS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {user.name}
            </span>
            <Button variant="ghost" className="min-h-11" onClick={signOut}>
              <LogOut aria-hidden />
              Sair
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <SessionDialog login={user.login} onSignOut={signOut} />
    </div>
  );
}
