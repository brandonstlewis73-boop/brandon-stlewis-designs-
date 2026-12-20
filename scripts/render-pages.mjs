import { pages, origin } from "../site-pages.mjs";
const escapeAttr = (value) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function renderPage(template, page) {
  const { title, description, path } = pages[page];
  const canonical = origin + path;
  const metadata = new Map([
    ["description", description], ["og:title", title], ["og:description", description],
    ["og:url", canonical], ["twitter:title", title], ["twitter:description", description],
  ]);
  return template
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeAttr(title) + "</title>")
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, () => '<link rel="canonical" href="' + canonical + '" />')
    .replace(/<meta\s+(name|property)="([^"]+)"\s+content="[^"]*"\s*\/>/g, (tag, attr, key) =>
      metadata.has(key) ? '<meta ' + attr + '="' + key + '" content="' + escapeAttr(metadata.get(key)) + '" />' : tag
    )
    .replace(/<section\b[^>]*\bdata-page="([^"]+)"[^>]*>/g, (tag, section) => {
      const clean = tag.replace(/\s+hidden(?=\s|>)/, "");
      return section === page ? clean : clean.slice(0, -1) + " hidden>";
    });
}
