import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import mkcert from "vite-plugin-mkcert";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ command, mode }) => ({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    command === "serve" && mode !== "test" ? mkcert() : null,
    mode !== "test"
      ? VitePWA({
          registerType: "prompt",
          injectRegister: "script-defer",
          manifest: false,
          includeAssets: [
            "manifest.json",
            "apple-touch-icon.png",
            "icon-192.png",
            "icon-512.png",
            "icon-512-maskable.png",
            "icon-192.svg",
            "icon-512.svg",
            "male_icon_smooth_rounded.svg",
            "female_icon_smooth_rounded.svg",
            "legal.html",
          ],
          workbox: {
            globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,webmanifest}"],
            globIgnores: ["**/models/**", "**/guides/**"],
            maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
            navigateFallback: "/index.html",
            navigateFallbackDenylist: [
              /^\/models\//,
              /^\/guides\//,
              /^\/\.well-known\//,
              /^\/legal\.html$/,
              /^\/robots\.txt$/,
              /^\/llms\.txt$/,
            ],
            runtimeCaching: [
              {
                urlPattern: /\/models\/(?:.*\.glb|anatomy\/(?:1024|2048)\.png)(\?.*)?$/i,
                handler: "CacheFirst",
                options: {
                  cacheName: "htf-3d-models",
                  cacheableResponse: { statuses: [0, 200] },
                  expiration: {
                    maxEntries: 64,
                    maxAgeSeconds: 60 * 60 * 24 * 90,
                  },
                },
              },
              {
                urlPattern: /\/guides\/.*\.(webp|png|jpe?g|gif|svg)$/i,
                handler: "CacheFirst",
                options: {
                  cacheName: "htf-2d-guides",
                  cacheableResponse: { statuses: [0, 200] },
                  expiration: {
                    maxEntries: 40,
                    maxAgeSeconds: 60 * 60 * 24 * 90,
                  },
                },
              },
            ],
          },
        })
      : null,
  ].filter(Boolean),
  server: {
    port: 3000,
    host: true,
    https: command === "serve" && mode !== "test" ? {} : undefined,
  },
  test: {
    exclude: ["node_modules/**", "dist/**", "e2e/**", ".agents/**"],
  },
}));
