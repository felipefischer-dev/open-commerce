import { index, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("produtos", "routes/products.tsx"),
  route("produtos/:slug", "routes/product.tsx"),
  route("sobre", "routes/about.tsx"),
  route("trocas", "routes/returns.tsx"),
  route("carrinho", "routes/cart.tsx"),
  route("carrinho/cotacao", "routes/cart-quote.ts"),
  route("finalizar", "routes/checkout.tsx"),
  route("finalizar/pedido", "routes/place-order.ts"),
  route("pedido/:token", "routes/order.tsx"),
  route("pedido/:token/pagamento", "routes/order-payment.ts"),
  route("pedido/:token/situacao", "routes/order-status.ts"),
  route("cep/:postalCode", "routes/postal-code.ts"),
  route("media/:file", "routes/media.ts"),
  route("health", "routes/health.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
