import type { ReactNode } from "react";
import { getShownTags, type Cocktail } from "../lib/recipes";
import { RecipeBasics } from "./RecipeBasics";
import { CardGlass } from "./RecipeIcon";
import { TastingNotes } from "./TastingNotes";

interface RecipeArticleProps {
  recipe: Cocktail;
  // What only works once Coupe has loaded. The recipe files leave these out.
  backLink?: ReactNode;
  markButtons?: ReactNode;
  ownNotes?: ReactNode;
  missing?: ReactNode;
  error?: string | null;
  similar?: ReactNode;
}

export function RecipeArticle({
  recipe,
  backLink,
  similar,
  ...shown
}: RecipeArticleProps) {
  const { source, attributions, references } = recipe;
  const tags = getShownTags(recipe);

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
          {tags.length > 0 && <p className="tag-list">{tags.join(" · ")}</p>}
        </div>
        <CardGlass glass={recipe.glass} ice={recipe.ice} />
      </header>

      <RecipeBasics recipe={recipe} heading="h2" {...shown} />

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
        {source.changes?.map(({ date, what }, index) => (
          <p key={index}>Changed by Coupe on {date}: {what}</p>
        ))}
      </section>
    </article>
  );
}
