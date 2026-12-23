import { useEffect } from "react";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  redirect,
  ScrollRestoration,
  useLocation,
} from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ApiError, messageFrom } from "@/lib/api";
import { returnPath, returnState } from "@/lib/return-path";
import { getToken } from "@/lib/session";
import { AccountPage } from "@/pages/account-page";
import { DeliveriesPage } from "@/pages/deliveries-page";
import { HomePage } from "@/pages/home-page";
import { LoginPage } from "@/pages/login-page";
import { OrderPage } from "@/pages/order-page";
import { OrdersPage } from "@/pages/orders-page";
import { EditProductPage, NewProductPage } from "@/pages/product-page";
import { ProductsPage } from "@/pages/products-page";
import { StorePage } from "@/pages/store-page";
import {
  EditTestimonialPage,
  NewTestimonialPage,
} from "@/pages/testimonial-page";
import { TestimonialsPage } from "@/pages/testimonials-page";
import { endSession, useMe } from "@/queries/auth.queries";

function GuestOnly() {
  const { state } = useLocation();
  // O token entra antes de a tela de entrada navegar: as duas vão ao mesmo lugar.
  if (getToken()) return <Navigate to={returnPath(state)} replace />;
  return <Outlet />;
}

function RequireAuth() {
  const location = useLocation();
  const hasToken = getToken() !== null;
  const { data: user, error, refetch } = useMe({ enabled: hasToken });
  // Com o usuário já carregado, quem cuida da sessão vencida é o diálogo do
  // painel: trocar de tela aqui apagaria o que está sendo digitado.
  const refused = !user && error instanceof ApiError && error.status === 401;

  useEffect(() => {
    if (refused) endSession();
  }, [refused]);

  if (user) return <AppShell user={user} />;
  if (!hasToken || refused) {
    return <Navigate to="/login" replace state={returnState(location)} />;
  }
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

function Root() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

/**
 * Sair é uma rota, e não um clique que apaga a sessão: assim um formulário com
 * alterações não salvas pergunta antes, enquanto a sessão ainda vale.
 */
function signOut(): Response {
  endSession();
  return redirect("/login");
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<Root />}>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/pedidos" element={<OrdersPage />} />
        <Route path="/pedidos/:id" element={<OrderPage />} />
        <Route path="/produtos" element={<ProductsPage />} />
        <Route path="/produtos/novo" element={<NewProductPage />} />
        <Route path="/produtos/:id" element={<EditProductPage />} />
        <Route path="/entregas" element={<DeliveriesPage />} />
        <Route path="/loja" element={<StorePage />} />
        <Route path="/depoimentos" element={<TestimonialsPage />} />
        <Route path="/depoimentos/novo" element={<NewTestimonialPage />} />
        <Route path="/depoimentos/:id" element={<EditTestimonialPage />} />
        <Route path="/conta" element={<AccountPage />} />
      </Route>
      <Route path="/sair" loader={signOut} element={null} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>,
  ),
);

export function App() {
  return <RouterProvider router={router} />;
}
