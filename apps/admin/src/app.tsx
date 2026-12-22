import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ApiError, getToken, messageFrom } from "@/lib/api";
import { AccountPage } from "@/pages/account-page";
import { HomePage } from "@/pages/home-page";
import { LoginPage } from "@/pages/login-page";
import { endSession, useMe } from "@/queries/auth.queries";

function GuestOnly() {
  if (getToken()) return <Navigate to="/" replace />;
  return <Outlet />;
}

function RequireAuth() {
  const hasToken = getToken() !== null;
  const { data: user, error, refetch } = useMe({ enabled: hasToken });
  const expired = error instanceof ApiError && error.status === 401;

  useEffect(() => {
    if (expired) endSession();
  }, [expired]);

  if (!hasToken || expired) return <Navigate to="/login" replace />;
  if (user) return <AppShell user={user} />;
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      {error ? (
        <div role="alert" className="space-y-4">
          <p>{messageFrom(error)}</p>
          <Button onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      ) : (
        <p role="status" className="text-muted-foreground">
          Carregando o painel…
        </p>
      )}
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/conta" element={<AccountPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
