import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pages } from "../site-pages.mjs";
import { renderPage } from "./render-pages.mjs";

const output = "dist";
const rootFiles = ["404.html", "styles.css", "script.js", "site-pages.mjs", "manifest.webmanifest", "robots.txt", "sitemap.xml", "review-config.json"];
await mkdir(output, { recursive: true });
await cp("assets", join(output, "assets"), { recursive: true });
for (const file of rootFiles) await cp(file, join(output, file));
const template = await readFile("index.html", "utf8");
for (const [name, { path }] of Object.entries(pages)) {
  const filename = path === "/" ? "index.html" : path.slice(1) + ".html";
  await writeFile(join(output, filename), renderPage(template, name), "utf8");
}
console.log("Generated " + Object.keys(pages).length + " route-specific HTML files.");
