/** O pouco que os testes da loja usam da API de teste. */
export declare function startShop(): Promise<{
  app: { listen(options: { port: number; host: string }): Promise<string> };
  reset(): Promise<unknown>;
  createProduct(): Promise<TestProduct>;
  stop(): Promise<void>;
}>;

export interface TestProduct {
  slug: string;
  priceCents: number;
  variants: { id: string }[];
}

/** O que o processo da API manda quando está pronto. */
export interface TestApi {
  url: string;
  product: TestProduct;
}
