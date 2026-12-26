import type { ReactNode } from "react";
import type { Cocktail } from "../lib/recipes";
import { recipeHistoryUrl } from "../lib/sourceCode";
import { RecipeBasics } from "./RecipeBasics";
import { CardGlass } from "./RecipeIcon";
import { TastingNotes } from "./TastingNotes";
import type { Bar } from "./useBar";
import { OtherVersions, VersionLine } from "./Versions";

interface RecipeArticleProps {
  recipe: Cocktail;
  // What only works once Coupe has loaded. The recipe files leave these out.
  bar?: Bar;
  backLink?: ReactNode;
  markButtons?: ReactNode;
  ownNotes?: ReactNode;
  missing?: ReactNode;
  error?: string | null;
  similar?: ReactNode;
}

// The date has no time, so it must not shift with the visitor's time zone.
const formatDay = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

export function RecipeArticle({
  recipe,
  bar,
  backLink,
  similar,
  ...shown
}: RecipeArticleProps) {
  const { source, attributions, references } = recipe;
  const historyUrl = recipeHistoryUrl(recipe.id);

  return (
    <article className="recipe-detail" aria-labelledby="recipe-title">
      {backLink}
      <header className="recipe-header">
        <div className="recipe-header-text">
          <p className="eyebrow">Cocktail recipe</p>
          <div className="recipe-title">
            <h1 id="recipe-title">{recipe.name}</h1>
            <TastingNotes notes={recipe.tastingNotes} />
          </div>
        </div>
        <CardGlass glass={recipe.glass} ice={recipe.ice} />
      </header>

      <VersionLine recipe={recipe} />
      <RecipeBasics recipe={recipe} heading="h2" {...shown} />
      <OtherVersions recipe={recipe} bar={bar} heading="h2" />

      {similar}

      {attributions.length > 0 && (
        <section aria-labelledby="attributions-title">
          <h2 id="attributions-title">Attributions</h2>
          <ul className="credit-list">
            {attributions.map(({ role, name, location: place, url }, index) => (
              <li key={index}>
                <span>{role}</span>{" "}
                {url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : name}
                {place && `, ${place}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {references.length > 0 && (
        <section aria-labelledby="references-title">
          <h2 id="references-title">References</h2>
          <ul className="credit-list">
            {references.map(({ type, title, detail, url }, index) => (
              <li key={index}>
                <span>{type}</span>{" "}
                {url ? <a href={url} target="_blank" rel="noreferrer">{title}</a> : title}
                {detail && `, ${detail}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="source-panel" aria-labelledby="source-title">
        <h2 id="source-title">Recipe data</h2>
        <p><strong>{source.name}</strong></p>
        <p>
          <a href={source.url} target="_blank" rel="noreferrer">Direct source</a>
        </p>
        <p>{source.attribution}</p>
        {/* Bar Assistant's only says how Coupe got the data, which its license doesn't ask for. */}
        {source.id !== "bar-assistant-data" && <p>{source.reuseNote}</p>}
        {source.changedByCoupe && (
          <p>
            Changed by Coupe, {formatDay(source.changedByCoupe)}.
            {historyUrl && <>{" "}<a href={historyUrl} target="_blank" rel="noreferrer">See changes</a></>}
          </p>
        )}
      </section>
    </article>
  );
}
