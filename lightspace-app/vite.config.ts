import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: "lightspace-mode-metadata",
    transformIndexHtml(html) {
      if (mode !== "pilot") return html;
      return html.replace(/<title>.*?<\/title>/, "<title>LightSpace | Bidgrove native services</title>")
        .replace(/<meta\s+name="description"[\s\S]*?\/>/, '<meta name="description" content="A project workspace for scoped services, quote review, payment and delivery. Pilot availability is set by the service operator." />');
    },
  }],
}));
