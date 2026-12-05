import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { buildProof, sourceStatus, type SourceStatus } from "./proof.config.ts";

/** Publishes the evidence map, plus the deployment it describes, as /par.json for anyone (or any agent)
 *  to read without running the app. */
function parManifest(proof: ReturnType<typeof buildProof>, source: SourceStatus | null, env: Record<string, string>, sourceUrl: string): Plugin {
  return {
    name: "par-manifest",
    generateBundle() {
      const manifest = {
        name: "Par",
        description: "Fair launches on Elysium: one clearing price per sale, a fee ramp at open, locked Uniswap v4 liquidity, public dev allocation.",
        chainId: Number(env.VITE_CHAIN_ID || 99901),
        factory: env.VITE_FACTORY || null,
        fromBlock: env.VITE_FROM_BLOCK ? Number(env.VITE_FROM_BLOCK) : null,
        deployed: !!env.VITE_FACTORY,
        source: sourceUrl || null,
        sourceCommit: proof.commit,
        explorerVerification: source,
        verifyPage: "/app/verify",
        ...proof,
      };
      this.emitFile({ type: "asset", fileName: "par.json", source: JSON.stringify(manifest, null, 2) });
    },
  };
}

export default defineConfig(async ({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const proof = buildProof();
  // The public repository. Set VITE_SOURCE_URL to override it, or to an empty value to hide source links.
  const sourceUrl = env.VITE_SOURCE_URL ?? "https://github.com/Restartarc/elysium-launchpad";
  const source = command === "build" ? await sourceStatus(env) : null;
  return {
  define: { __PROOF__: JSON.stringify(proof), __SOURCE__: JSON.stringify(source), "import.meta.env.VITE_SOURCE_URL": JSON.stringify(sourceUrl) },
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
    parManifest(proof, source, env, sourceUrl),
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
        id: "/app",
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
};
});
