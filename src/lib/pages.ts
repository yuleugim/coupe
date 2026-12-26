import type { Cocktail } from "./recipes";

export const siteAddress = "https://coupe.migueluy.workers.dev";

// Where AI agents connect. The Worker answers it; see worker/mcp.ts.
export const agentAddress = `${siteAddress}/mcp`;

export interface PageInfo {
  title: string;
  description: string;
  // Whether search engines may list the page.
  listed: boolean;
}

const homeDescription =
  "Find out what cocktails you can make with the ingredients in your home bar. Free, no account needed.";

// Every page except the recipes. The build makes a file for each, so a page
// that is missing here opens as "not found".
export const pages = {
  "/": {
    title: "Coupe: what cocktails can I make from my home bar?",
    description: homeDescription,
    listed: true,
  },
  "/agents": {
    title: "Use Coupe with Claude, ChatGPT, or another AI agent",
    description:
      "Connect your AI agent to Coupe over MCP and ask which cocktails you can make with what you have at home. Free, no account needed.",
    listed: true,
  },
  "/privacy": {
    title: "Privacy policy | Coupe",
    description: "What Coupe stores, how it is used, and who handles it.",
    listed: true,
  },
  "/suggestions": {
    title: "Cocktail suggestions | Coupe",
    description: homeDescription,
    listed: false,
  },
  "/bar": {
    title: "My bar | Coupe",
    description: "The ingredients in your home bar.",
    listed: false,
  },
  "/connected-agents": {
    title: "Connected agents | Coupe",
    description: "The AI agents that can use your account, and what they changed.",
    listed: false,
  },
  "/connect": {
    title: "Connect your agent | Coupe",
    description: "Choose whether an AI agent may use your account.",
    listed: false,
  },
  "/login": {
    title: "Sign in | Coupe",
    description: "Sign in to use your bar on all your devices.",
    listed: false,
  },
} satisfies Record<string, PageInfo>;

export const notFoundPage: PageInfo = {
  title: "Page not found | Coupe",
  description: "This page doesn't exist.",
  listed: false,
};

// Most recipes are republished from other collections, which search engines may
// treat as spam when there are thousands. Only the well-known drinks are listed.
const listedTags = ["IBA Cocktail", "Classic"];
export const isWellKnown = ({ tags }: Cocktail) => tags.some((tag) => listedTags.includes(tag));

export function recipePage(recipe: Cocktail): PageInfo {
  const { ingredients, version, versionOf, sameAs } = recipe;
  // Two pages with one title would look the same in a list of tabs or bookmarks.
  const name = versionOf && version ? `${recipe.name}, ${version}` : recipe.name;
  const names = ingredients.filter(({ required }) => required).map((ingredient) => ingredient.name);
  const shown = names.length > 5 ? [...names.slice(0, 4), `${names.length - 4} more`] : names;
  const list = new Intl.ListFormat("en").format(shown);
  return {
    title: `${name} recipe | Coupe`,
    description: `How to make ${name}${list && ` with ${list}`}. See whether you have what it takes in your home bar.`,
    listed: isWellKnown(recipe) && !sameAs,
  };
}
