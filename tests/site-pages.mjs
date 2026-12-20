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
