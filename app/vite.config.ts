import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "viem", test: /node_modules[\\/](viem|ox|abitype|@noble|@scure|@adraffy)[\\/]/ },
            { name: "react", test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png", "brand/*", "sample/*"],
      manifest: {
        name: "Par: fair launches on Elysium",
        short_name: "Par",
        description: "Fair launches on Elysium. One clearing price for every buyer, a fee ramp at open, liquidity locked for good, and the dev's wallets in plain sight.",
        theme_color: "#06100e",
        background_color: "#06100e",
        display: "standalone",
        orientation: "portrait",
        start_url: "/app",
        scope: "/",
        categories: ["finance"],
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Launch a token", url: "/app/launch", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] },
          { name: "Claims", url: "/app/claims", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,jpg,webp,woff2}"],
        navigateFallback: "/index.html",
        runtimeCaching: [
          { urlPattern: /^https:\/\/api\.geckoterminal\.com\//, handler: "NetworkFirst", options: { cacheName: "prices", expiration: { maxEntries: 50, maxAgeSeconds: 3600 } } },
        ],
      },
    }),
  ],
});
