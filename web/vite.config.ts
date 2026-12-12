import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Public address of the site, for canonical links, social previews and the sitemap.
// Set SITE_URL (e.g. https://thesixthdegree.io) once the domain is live; on Vercel it
// falls back to the project's production address.
const SITE = (process.env.SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://thesixthdegree.io"))
  .replace(/\/$/, "");

function seo(): Plugin {
  return {
    name: "sixth-degree-seo",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", SITE),
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: "asset", fileName: "robots.txt", source:
        `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source:
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url><loc>${SITE}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n</urlset>\n` });
    },
  };
}

export default defineConfig({
  plugins: [react(), seo()],
  base: process.env.BASE ?? "/",
  server: { fs: { allow: [".."] }, proxy: { "/api": "http://127.0.0.1:8787" } },
});
