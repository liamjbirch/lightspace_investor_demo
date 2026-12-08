import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const localBackend = process.argv.includes("--docuscout");
const label = localBackend
  ? "com.lightspace.docuscout-demo"
  : "com.lightspace.investor-demo";
const port = localBackend ? "4185" : "4173";
const output = localBackend ? ".local/docuscout-dist" : "dist";
const url = `http://127.0.0.1:${port}/${localBackend ? "" : "tour"}`;
const action = process.argv[2] || "start";
if (process.platform !== "darwin") {
  console.error(
    "This background launcher is for macOS. Use npm run dev on other systems.",
  );
  process.exit(1);
}
const running =
  spawnSync("launchctl", ["list", label], { encoding: "utf8" }).status === 0;
if (action === "stop") {
  if (running) {
    const result = spawnSync("launchctl", ["remove", label], {
      encoding: "utf8",
    });
    if (result.status !== 0)
      throw new Error(result.stderr || "Could not stop local preview");
  }
  console.log("LightSpace background preview stopped.");
  process.exit(0);
}
if (action !== "start") throw new Error("Use start or stop.");
if (!existsSync(join(root, output, "index.html")))
  throw new Error(
    `Run npm run ${localBackend ? "build:docuscout" : "build"} first.`,
  );
if (!running) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    if (response.ok)
      throw new Error(
        `Port ${port} is occupied. Stop the existing server before starting the background preview.`,
      );
  } catch (error) {
    if (error.message?.startsWith(`Port ${port}`)) throw error;
  }
  mkdirSync(join(root, ".local"), { recursive: true });
  const result = spawnSync(
    "launchctl",
    [
      "submit",
      "-l",
      label,
      "-o",
      join(
        root,
        localBackend ? ".local/docuscout-preview.log" : ".local/preview.log",
      ),
      "-e",
      join(
        root,
        localBackend
          ? ".local/docuscout-preview.error.log"
          : ".local/preview.error.log",
      ),
      "--",
      process.execPath,
      join(root, "node_modules/vite/bin/vite.js"),
      "preview",
      root,
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
      "--outDir",
      join(root, output),
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(result.stderr || "Could not start local preview");
}
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    const html = await response.text();
    if (
      response.ok &&
      html.includes("LightSpace | A shared home for regeneration")
    ) {
      console.log(`LightSpace is ready: ${url}`);
      console.log(
        `Runs independently of this chat until stopped or you sign out. Stop with npm run ${localBackend ? "demo:docuscout:stop" : "demo:stop"}.`,
      );
      process.exit(0);
    }
  } catch {
    /* Wait for the background service to bind. */
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
}
throw new Error(
  "Preview did not become ready. Check .local/preview.error.log.",
);
