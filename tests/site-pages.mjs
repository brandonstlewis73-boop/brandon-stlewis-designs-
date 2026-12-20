import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pages, origin, share } from "../site-pages.mjs";

test("all eight signed-out landing routes get unique HTML metadata and their active section without JS", async () => {
  const titles = new Set(), descriptions = new Set();
  for (const [name, { path }] of Object.entries(pages)) {
    const filename = path === "/" ? "index.html" : path.slice(1) + ".html";
    const html = await readFile("dist/" + filename, "utf8");
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && description, name);
    assert.ok(!titles.has(title) && !descriptions.has(description), name);
    titles.add(title);
    descriptions.add(description);
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
    assert.ok(html.includes('property="og:url" content="' + origin + path + '"'));
    assert.ok(html.includes('property="og:image" content="' + share + '"'));
    assert.match(html, /class="mobile-quote-cta" href="\/contact"/);
    const visible = Array.from(html.matchAll(/<section[^>]*data-page="([^"]+)"[^>]*>/g))
      .filter(([tag]) => !/\shidden(?=\s|>)/.test(tag)).map(([, key]) => key);
    assert.deepEqual(visible, [name]);
  }
  assert.ok((await readFile("dist/assets/bsd-share-card-v1.jpg")).length > 1000);
  assert.match(await readFile("dist/404.html", "utf8"), /Page Not Found/);
});

test("all public routes use only same-origin fonts and keep their original families", async () => {
  const css = await readFile("dist/styles.css", "utf8");
  const { headers } = JSON.parse(await readFile("vercel.json", "utf8"));
  const config = JSON.stringify(headers);
  const externalFontHosts = /fonts\.(?:googleapis|gstatic)\.com/i;
  assert.doesNotMatch(css, externalFontHosts);
  assert.doesNotMatch(config, externalFontHosts);
  assert.match(config, /font-src 'self'/);
  for (const { path } of Object.values(pages)) {
    const file = path === "/" ? "index.html" : path.slice(1) + ".html";
    assert.doesNotMatch(await readFile("dist/" + file, "utf8"), externalFontHosts);
  }
  for (const family of ["Inter", "Space Grotesk"]) {
    assert.match(css, new RegExp("font-family: '" + family + "'"));
    const license = family.toLowerCase().replace(/ /g, "-") + "-OFL.txt";
    assert.match(await readFile("dist/assets/fonts/bsd-v1/" + license, "utf8"), /SIL OPEN FONT LICENSE/);
  }
  const fontAssets = Array.from(css.matchAll(/url\((\/assets\/fonts\/bsd-v1\/[^)]+\.woff2)\)/g), match => match[1]);
  assert.equal(new Set(fontAssets).size, 10);
  for (const asset of fontAssets) {
    const bytes = await readFile("dist" + asset);
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "wOF2");
  }
});
