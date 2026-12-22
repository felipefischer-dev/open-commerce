import { ProductAvailability, ProductStatus } from "@open-commerce/shared";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type { SaveProductInput } from "../services/products/products.schema.js";

/** Produto simples válido, com os campos trocados pelo teste. */
export function productInput(
  changes: Partial<SaveProductInput> = {},
): SaveProductInput {
  return {
    name: "Camiseta",
    description: "Algodão",
    status: ProductStatus.DRAFT,
    availability: ProductAvailability.IN_STOCK,
    priceCents: 5990,
    productionDays: 0,
    package: null,
    options: [],
    variants: [{ optionValues: [], priceCents: null, stock: 3, active: true }],
    ...changes,
  };
}

function multipart(content: Buffer, fileName: string, type: string) {
  const boundary = "limite-do-teste";
  return {
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: ${type}\r\n\r\n`,
      ),
      content,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  };
}

export interface ApiClient {
  send(
    method: "GET" | "POST" | "PUT" | "DELETE",
    url: string,
    payload?: object,
  ): Promise<LightMyRequestResponse>;
  /** O nome e o tipo declarados são sempre de JPEG: só o conteúdo decide. */
  upload(productId: string, content: Buffer): Promise<LightMyRequestResponse>;
  /** Como `upload`, para qualquer rota que receba uma foto. */
  uploadTo(url: string, content: Buffer): Promise<LightMyRequestResponse>;
}

/** Pedidos à API em nome de uma sessão. */
export function apiClient(app: FastifyInstance, token: string): ApiClient {
  const authorization = `Bearer ${token}`;

  async function uploadTo(url: string, content: Buffer) {
    const { headers, payload } = multipart(content, "foto.jpg", "image/jpeg");
    return app.inject({
      method: "POST",
      url,
      headers: { ...headers, authorization },
      payload,
    });
  }

  return {
    async send(method, url, payload) {
      return app.inject({ method, url, payload, headers: { authorization } });
    },
    async upload(productId, content) {
      return uploadTo(`/products/${productId}/images`, content);
    },
    uploadTo,
  };
}
