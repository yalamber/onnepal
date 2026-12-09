import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

const isProd = process.env.NODE_ENV === "production";

export default defineConfig({
  base: isProd ? "https://onnepal.com" : undefined,
  plugins: [
    vinext(),
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
    }),
  ],
  resolve: {
    alias: [
      // pmtiles' zip dependency: its Node build calls createRequire and
      // reaches for worker_threads at load. The browser build is plain JS and
      // is what a Worker should run.
      { find: /^fflate$/, replacement: 'fflate/browser' },
    ],
  },
  build: {
    rollupOptions: {
      external: ["cloudflare:workers"],
    },
  },
});
