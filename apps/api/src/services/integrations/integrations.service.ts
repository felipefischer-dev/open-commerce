import { freightConfig, mailConfig, paymentConfig } from "../../infra/env.js";

/** O que está configurado no .env, sem mostrar nenhuma chave. */
export interface IntegrationsDto {
  payments: boolean;
  freight: boolean;
  /** Fretes do ambiente de testes do Melhor Envio. */
  freightSandbox: boolean;
  email: boolean;
}

export function read(): IntegrationsDto {
  return {
    payments: paymentConfig !== null,
    freight: freightConfig !== null,
    freightSandbox: freightConfig?.sandbox ?? false,
    email: mailConfig !== null,
  };
}

export * as IntegrationsService from "./integrations.service.js";
