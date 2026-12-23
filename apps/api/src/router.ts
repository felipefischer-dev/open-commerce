import type { FastifyInstance } from "fastify";
import { bootstrap } from "fastify-decorators";
import AuthController from "./services/auth/auth.controller.js";
import CatalogController from "./services/catalog/catalog.controller.js";
import CheckoutController from "./services/checkout/checkout.controller.js";
import DeliverySettingsController from "./services/delivery-settings/delivery-settings.controller.js";
import HealthController from "./services/health/health.controller.js";
import IntegrationsController from "./services/integrations/integrations.controller.js";
import MediaController from "./services/media/media.controller.js";
import OrdersController from "./services/orders/orders.controller.js";
import WebhooksController from "./services/payments/webhooks.controller.js";
import ProductsController from "./services/products/products.controller.js";
import StoreController from "./services/store/store.controller.js";
import TestimonialsController from "./services/testimonials/testimonials.controller.js";

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(bootstrap, {
    controllers: [
      HealthController,
      AuthController,
      ProductsController,
      MediaController,
      CatalogController,
      StoreController,
      DeliverySettingsController,
      CheckoutController,
      OrdersController,
      WebhooksController,
      IntegrationsController,
      TestimonialsController,
    ],
  });
}
