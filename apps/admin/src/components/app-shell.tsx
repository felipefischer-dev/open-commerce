import { LogOut } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { SessionDialog } from "@/components/session-dialog";
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/", label: "Início", end: true },
  { to: "/produtos", label: "Produtos", end: false },
  { to: "/loja", label: "Loja", end: true },
  { to: "/depoimentos", label: "Depoimentos", end: false },
  { to: "/conta", label: "Conta", end: true },
] as const;

export function AppShell({ user }: { user: User }) {
  const navigate = useNavigate();
  const signOut = () => navigate("/sair", { replace: true });

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
          <p className="font-semibold">Painel da loja</p>
          <nav
            aria-label="Principal"
            className="order-last flex w-full flex-wrap gap-1 sm:order-none sm:w-auto"
          >
            {LINKS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
