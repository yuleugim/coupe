import type { ReactNode } from "react";
import { glassIcons } from "./RecipeIcon";

// The name in the header, with the glass from the website's icon.
export function BrandName() {
  return (
    <>
      <svg className="brand-icon back-bar-only" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <path d={glassIcons.Coupe} />
      </svg>
      Coupe
    </>
  );
}

// Phones show only the heading when it is short, for people who know Coupe.
export function HomeIntro({ short = false }: { short?: boolean }) {
  return (
    <div className={short ? "home-intro home-intro-short" : "home-intro"}>
      <p className="eyebrow">Your home bar</p>
      <h1 id="suggestions-title">What cocktails can I make?</h1>
      <p>
        Add the bottles and mixers you have at home. Coupe shows the cocktail recipes you can make
        right now, and what you're missing for the rest. It's free, and you don't need an account.
      </p>
      <p className="home-agents">
        You can also <a href="/agents">ask through your AI agent</a>, such as Claude or ChatGPT.
      </p>
    </div>
  );
}

// What a visitor sees until Coupe is ready. index.html contains the same markup,
// so it shows before any JavaScript runs, also to search engines and AI tools.
export function HomePlaceholder() {
  return <PagePlaceholder><HomeIntro /></PagePlaceholder>;
}

export function PagePlaceholder({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell page-placeholder">
      <header className="app-header"><a className="brand" href="/"><BrandName /></a></header>
      <main className="app-main">{children}</main>
    </div>
  );
}
