// @ts-check
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import sitemap from "@astrojs/sitemap";
import { viteStaticCopy } from "vite-plugin-static-copy";
import AstroPWA from "@vite-pwa/astro";
// import basicSsl from "@vitejs/plugin-basic-ssl";

const feedbackDisabled = process.env.PUBLIC_DISABLE_FEEDBACK === "true";

// https://astro.build/config
export default defineConfig({
  site: "https://1.tools",
  trailingSlash: "always",
  integrations: [
    svelte(),
    react(),
    sitemap({
      filter: (page) => {
        const pathname = new URL(page).pathname;
        if (["/404", "/404/", "/404.html", "/open", "/open/"].includes(pathname)) return false;
        if (feedbackDisabled && pathname.startsWith("/feedback")) return false;
        return true;
      },
    }),
    AstroPWA({
      registerType: "autoUpdate",
      injectRegister: false, // Registered in Layout.astro
      manifest: {
        name: "1 Tools - Utility Tools",
        short_name: "1 Tools",
        description: "A collection of utility tools for text processing, converters, encoders/decoders, generators, timers, network tools, graphics, and more",
        theme_color: "#1a1a1a",
        background_color: "#1a1a1a",
        display: "standalone",
        start_url: "/",
        scope: "/",
        id: "/",
        launch_handler: { client_mode: "navigate-new" },
        shortcuts: [
          { name: "Open a file", url: "/open/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
          { name: "Notepad", url: "/text/notepad/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
          { name: "JSON Toolkit", url: "/converter/json/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
          { name: "PDF", url: "/pdf/", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
        ],
        share_target: {
          action: "/open/",
          method: "POST",
          enctype: "multipart/form-data",
          params: {
            title: "title",
            text: "text",
            url: "url",
            files: [{ name: "files", accept: ["*/*"] }],
          },
        },
        file_handlers: [
          {
            action: "/open/",
            accept: {
              "application/json": [".har", ".jsonl", ".ndjson", ".geojson"],
              "application/gpx+xml": [".gpx"],
              "application/pkix-cert": [".pem", ".crt", ".cer", ".der", ".csr"],
              "application/vnd.apache.parquet": [".parquet"],
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
              "application/vnd.sqlite3": [".sqlite", ".sqlite3", ".db"],
              "application/x-subrip": [".srt"],
              "font/ttf": [".ttf", ".otf", ".woff", ".woff2"],
              "image/svg+xml": [".svg"],
              "model/gltf-binary": [".glb", ".gltf", ".stl", ".obj", ".step", ".stp"],
              "text/csv": [".csv", ".tsv"],
              "text/vtt": [".vtt"],
              "text/x-patch": [".patch", ".diff"],
            },
          },
        ],
        icons: [
          {
            src: "/pwa-64x64.png",
            sizes: "64x64",
            type: "image/png",
          },
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        importScripts: ["/share-target.js"],
        // Keep the first visit small. Assets of a tool are cached when it is opened.
        globPatterns: ["_astro/*.css", "favicon.*", "pwa-*.png", "manifest.webmanifest"],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigationPreload: true,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "pages-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
              networkTimeoutSeconds: 3,
            },
          },
          {
            // File names contain a hash, so cached copies never go stale.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_astro/"),
            handler: "CacheFirst",
            options: {
              cacheName: "assets-cache",
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 60, // 60 days
                purgeOnQuotaError: true,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "gstatic-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: "module",
      },
    }),
  ],
  vite: {
    resolve: {
      alias: [
        // The workbook UI must share one engine with the XLSX import and export.
        { find: /^@ironcalc\/wasm$/, replacement: fileURLToPath(import.meta.resolve("@ironcalc/wasm-xlsx")) },
      ],
    },
    plugins: [
      tailwindcss(),
      viteStaticCopy({
        targets: [
          {
            src: "node_modules/7z-wasm/License.txt",
            dest: "wasm",
            rename: { stripBase: true, name: "7zip-LICENSE.txt" },
          },
          {
            src: "node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js",
            dest: "wasm",
            rename: { stripBase: true, name: "ffmpeg-core.js" },
          },
          {
            src: "node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm",
            dest: "wasm",
            rename: { stripBase: true, name: "ffmpeg-core.wasm" },
          },
          {
            src: "node_modules/cron-js-wasm/wasm/module.wasm",
            dest: "wasm",
            rename: { stripBase: true, name: "cron.wasm" },
          },
          {
            src: "node_modules/pandoc-wasm/src/pandoc.wasm",
            dest: "wasm",
            rename: "pandoc.wasm",
          },
          {
            // curlconverter's browser parser loads both grammars from the site
            // root (see curlconverter/dist/src/shell/webParser.js).
            src: "node_modules/curlconverter/dist/tree-sitter-bash.wasm",
            dest: ".",
            rename: { stripBase: true },
          },
          {
            src: "node_modules/.pnpm/node_modules/web-tree-sitter/tree-sitter.wasm",
            dest: ".",
            rename: { stripBase: true },
          },
          {
            // 3D viewer: decoders loaded on demand only for the formats that need them.
            src: "node_modules/three/examples/jsm/libs/draco/{draco_decoder.js,draco_decoder.wasm,draco_wasm_wrapper.js}",
            dest: "wasm/3d/draco",
            rename: { stripBase: true },
          },
          {
            src: "node_modules/three/examples/jsm/libs/basis/{basis_transcoder.js,basis_transcoder.wasm}",
            dest: "wasm/3d/basis",
            rename: { stripBase: true },
          },
          {
            src: "node_modules/rhino3dm/{rhino3dm.js,rhino3dm.wasm}",
            dest: "wasm/3d/rhino3dm",
            rename: { stripBase: true },
          },
          {
            src: "node_modules/occt-import-js/dist/{occt-import-js.js,occt-import-js.wasm,license.occt.txt,license.occt-import-js.txt}",
            dest: "wasm/3d/occt",
            rename: { stripBase: true },
          },
          {
            src: "node_modules/web-ifc/web-ifc.wasm",
            dest: "wasm/3d/web-ifc",
            rename: { stripBase: true },
          },
          {
            // QR reader used by the fountain-coded file transfer. Served
            // locally so the tool keeps working offline (the library would
            // otherwise fetch it from a CDN at runtime).
            src: "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm",
            dest: "wasm",
            rename: "zxing_reader.wasm",
          },
        ],
      }),
      // basicSsl(),
    ],
    optimizeDeps: {
      exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util", "@ironcalc/wasm-xlsx"],
      include: ["mediabunny", "@mediabunny/aac-encoder", "@plussub/srt-vtt-parser", "idb-keyval"],
    },
  },
});
