/** O pouco que os testes da loja usam da API de teste. */
export declare function startShop(): Promise<{
  app: { listen(options: { port: number; host: string }): Promise<string> };
  reset(): Promise<unknown>;
  stop(): Promise<void>;
}>;
