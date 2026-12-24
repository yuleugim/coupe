import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { PagePlaceholder } from "../src/components/HomeIntro";
import { RecipeArticle } from "../src/components/RecipeArticle";
import { notFoundPage, pages, recipePage, siteAddress, type PageInfo } from "../src/lib/pages";
import { cocktails } from "../src/lib/recipes";
import { AgentsPage } from "../src/pages/AgentsPage";
import { NotFoundPage } from "../src/pages/NotFoundPage";
import { PrivacyPage } from "../src/pages/PrivacyPage";

export interface PageFile {
  fileName: string;
  source: string;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

// Replaces exactly one match, so a change to index.html can't be missed silently.
function replaceOnce(html: string, pattern: RegExp, replacement: string): string {
  if (html.match(new RegExp(pattern, "g"))?.length !== 1) {
    throw new Error(`index.html must contain ${pattern} once.`);
  }
  return html.replace(pattern, () => replacement);
}

function withInfo(html: string, info: PageInfo, address?: string): string {
  const title = escapeHtml(info.title);
  const description = escapeHtml(info.description);
  const tags = [
    `<title>${title}</title>`,
    `<meta property="og:site_name" content="Coupe" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    ...(address
      ? [
          `<meta property="og:url" content="${siteAddress}${address}" />`,
          `<link rel="canonical" href="${siteAddress}${address}" />`,
        ]
      : []),
    ...(info.listed ? [] : [`<meta name="robots" content="noindex" />`]),
  ];
  const described = replaceOnce(
    html,
    /<meta name="description"[^>]*>/,
    `<meta name="description" content="${description}" />`,
  );
  return replaceOnce(described, /<title>[^<]*<\/title>/, tags.join("\n    "));
}

function withBody(html: string, content: ReactNode): string {
  const body = content ? renderToStaticMarkup(<MemoryRouter>{content}</MemoryRouter>) : "";
  return replaceOnce(html, /<div id="root">[\s\S]*<\/div>(?=\s*(<script|<\/body>))/, `<div id="root">${body}</div>`);
}

// Pages whose text is worth reading without JavaScript.
const bodies: Partial<Record<string, ReactNode>> = {
  "/agents": <PagePlaceholder><AgentsPage /></PagePlaceholder>,
  "/privacy": <div className="page-placeholder"><PrivacyPage /></div>,
};

// Makes a file for every page from the built index.html, each with its own title,
// description, and text. Search engines, AI tools, and link previews read those
// without running JavaScript. In the browser, Coupe then draws the same page.
export function createPageFiles(indexHtml: string): PageFile[] {
  const files: PageFile[] = Object.entries<PageInfo>(pages).map(([address, info]) =>
    address === "/"
      ? { fileName: "index.html", source: withInfo(indexHtml, info, address) }
      : {
          fileName: `${address.slice(1)}.html`,
          source: withBody(withInfo(indexHtml, info, address), bodies[address]),
        },
  );

  files.push({
    fileName: "404.html",
    source: withBody(
      withInfo(indexHtml, notFoundPage),
      <PagePlaceholder><NotFoundPage /></PagePlaceholder>,
    ),
  });

  const listed = Object.entries<PageInfo>(pages).flatMap(([address, info]) =>
    info.listed ? [address] : [],
  );
  for (const recipe of cocktails) {
    const address = `/recipes/${recipe.id}`;
    const info = recipePage(recipe);
    if (info.listed) listed.push(address);
    files.push({
      fileName: `recipes/${recipe.id}.html`,
      source: withBody(
        withInfo(indexHtml, info, address),
        <PagePlaceholder><RecipeArticle recipe={recipe} /></PagePlaceholder>,
      ),
    });
  }

  files.push({
    fileName: "sitemap.xml",
    source: [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      ...listed.map((address) => `  <url><loc>${siteAddress}${address}</loc></url>`),
      `</urlset>`,
      "",
    ].join("\n"),
  });
  files.push({
    fileName: "robots.txt",
    source: `User-agent: *\nDisallow: /api/\nDisallow: /mcp\nDisallow: /recipe-data/\n\nSitemap: ${siteAddress}/sitemap.xml\n`,
  });
  return files;
}
