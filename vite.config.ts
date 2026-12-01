import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages では https://mikotorei.github.io/mabimoba-nikka/ で配信する
const BASE = "/mabimoba-nikka/";

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      includeManifestIcons: false,
      manifest: {
        name: "マビモバ日課帳",
        short_name: "日課帳",
        description: "マビノギモバイルの日課・週課をキャラごとに記録する",
        lang: "ja",
        start_url: BASE,
        scope: BASE,
        display: "standalone",
        background_color: "#1d1a24",
        theme_color: "#1d1a24",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,png,svg}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
