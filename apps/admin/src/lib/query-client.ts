import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    // Sem internet, a chamada falha na hora, com aviso. O padrão a guardaria
    // para enviar depois, com a pessoa já em outra tela.
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      // Com "always", precisa ser pedido: volta a ler quando a internet volta.
      refetchOnReconnect: true,
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});
