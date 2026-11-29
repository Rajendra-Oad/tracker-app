import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import mkcert from "vite-plugin-mkcert";

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    command === "serve" ? mkcert() : null,
  ].filter(Boolean),
  server: {
    port: 3000,
    host: true,
    https: true,
  },
}));
