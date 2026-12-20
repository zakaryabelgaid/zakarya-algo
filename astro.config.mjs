import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";

export default defineConfig({
  site: "https://zakarya-algo.vercel.app",
  output: "server",
  trailingSlash: "always",
  i18n: {
    defaultLocale: "fr",
    locales: ["fr", "ar", "en"],
    routing: "manual",
  },
  adapter: vercel(),
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => !page.includes("/control") && !page.includes("/api"),
    }),
  ],
  markdown: {
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
    },
  },
});
