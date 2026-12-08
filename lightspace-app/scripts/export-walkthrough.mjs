import { build } from "vite";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(
  root,
  "exports",
  "LightSpace-Interactive-Walkthrough.html",
);
const result = await build({
  root,
  publicDir: false,
  base: "./",
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
if (Array.isArray(result) || !("output" in result)) {
  throw new Error("Expected one Vite build output.");
}
const chunks = result.output.filter((asset) => asset.type === "chunk");
if (
  chunks.length !== 1 ||
  chunks[0].imports.length ||
  chunks[0].dynamicImports.length
) {
  throw new Error("The walkthrough must have one self-contained script.");
}
const css = result.output
  .filter((asset) => asset.type === "asset" && asset.fileName.endsWith(".css"))
  .map((asset) => String(asset.source))
  .join("\n");
const htmlAsset = result.output.find(
  (asset) => asset.fileName === "index.html",
);
if (!htmlAsset || htmlAsset.type !== "asset" || !css) {
  throw new Error("Missing HTML or styles.");
}
const images = {};
for (const name of await readdir(path.join(root, "public/images"))) {
  if (!/\.(jpe?g|png|webp|svg)$/i.test(name)) continue;
  const mime = /\.svg$/i.test(name)
    ? "image/svg+xml"
    : /\.jpe?g$/i.test(name)
      ? "image/jpeg"
      : `image/${path.extname(name).slice(1)}`;
  const bytes = await readFile(path.join(root, "public/images", name));
  images[name] = `data:${mime};base64,${bytes.toString("base64")}`;
}
const icon = (await readFile(path.join(root, "public/favicon.svg"))).toString(
  "base64",
);
const imageData = JSON.stringify(images).replace(/</g, "\\u003c");
const script = chunks[0].code.replace(/<\/script/gi, "<\\/script");
let html = String(htmlAsset.source)
  .replace('<html lang="en">', '<html lang="en" data-portable="true">')
  .replace(/<script\b[^>]*src=["'][^"']+["'][^>]*><\/script>/gi, "")
  .replace(/<link\b[^>]*rel="stylesheet"[^>]*>/gi, "")
  .replace(
    /<link\b[^>]*rel="icon"[^>]*>/gi,
    `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${icon}">`,
  )
  .replace(
    /<title>.*?<\/title>/,
    "<title>LightSpace Interactive Walkthrough</title>",
  )
  .replace("</head>", () => `<style>${css}</style>\n</head>`)
  .replace(
    "</body>",
    () =>
      `<noscript>Enable JavaScript in your browser to explore the LightSpace walkthrough.</noscript>\n<script id="portable-images" type="application/json">${imageData}</script>\n<script type="module">${script}</script>\n</body>`,
  );
if (/<(?:script|link)\b[^>]*(?:src|href)=["'](?:\.?\/|https?:)/i.test(html)) {
  throw new Error(
    "The exported file still references an external script or stylesheet.",
  );
}
await mkdir(path.dirname(destination), { recursive: true });
await writeFile(destination, html);
console.log(
  `Created ${destination} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB)`,
);
