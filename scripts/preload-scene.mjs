import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("out");
const files = JSON.parse(await readFile(path.join(root, "_next", "static", "scene-preload.json"), "utf8"));
if (!Array.isArray(files) || !files.length) throw new Error("The scene preload manifest is empty.");

for (const file of files) {
  if (typeof file !== "string" || !/^static\/chunks\/[\w./-]+\.js$/.test(file) || file.includes("..")) {
    throw new Error(`Invalid scene preload asset: ${file}`);
  }
  await access(path.join(root, "_next", file));
}

const page = path.join(root, "index.html");
const html = await readFile(page, "utf8");
const hints = files.map(file => `<link rel="preload" as="script" href="/_next/${file}" fetchpriority="low" data-scene-preload="true"/>`).join("");
// Hashed filenames come from this build, so deployment cannot preload old chunks.
const clean = html.replace(/<link\b[^>]*data-scene-preload="true"[^>]*\/>/g, "");
if (!clean.includes("<head>")) throw new Error("The exported homepage has no head element.");
await writeFile(page, clean.replace("<head>", `<head>${hints}`));
console.log(`Preloaded ${files.length} scene chunks at low priority in out/index.html.`);
