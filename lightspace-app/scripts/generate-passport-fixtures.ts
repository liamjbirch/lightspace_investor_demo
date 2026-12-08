// Run with the existing PipesXYZ tsx installation. No production data is read.
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const pipesRoot = process.argv[2];
const createdAt = process.argv[3];
if (!pipesRoot || !createdAt || Number.isNaN(Date.parse(createdAt))) {
  throw new Error("Usage: tsx scripts/generate-passport-fixtures.ts <PipesXYZ root> <ISO timestamp>");
}
const { createPropertyPassport, passportProperties } = await import(
  pathToFileURL(resolve(pipesRoot, "src/lib/property-passport.ts")).href
);
const passports = Object.fromEntries(
  await Promise.all(passportProperties.map(async (p: { id: string }) => [
    p.id,
    await createPropertyPassport(p.id, "stewardship", ["land", "operations", "water"], createdAt),
  ])),
);
await writeFile(new URL("../src/fixtures/property-passports.json", import.meta.url), JSON.stringify(passports, null, 2) + "\n");
console.log("Generated fictional property passports with original PipesXYZ checks and receipts.");
