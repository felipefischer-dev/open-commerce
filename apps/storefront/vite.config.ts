import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

const envDir = "../../";

export default defineConfig(({ mode }) => {
  // O servidor da loja lê API_URL do ambiente; no pnpm dev, ela vem do .env.
  const { API_URL } = loadEnv(mode, envDir, "API_URL");
  if (API_URL) process.env.API_URL = API_URL;

  return {
    envDir,
    plugins: [tailwindcss(), reactRouter()],
    resolve: {
      tsconfigPaths: true,
    },
    server: {
      strictPort: true,
    },
  };
});
