import type { ReactNode } from "react";
import {
  formatIngredientAmount,
  unspecified,
  type Cocktail,
  type CocktailIngredient,
} from "../lib/recipes";
import { glassIcons, preparationIcons, RecipeIcon } from "./RecipeIcon";

interface RecipeArticleProps {
  recipe: Cocktail;
  // What only works once Coupe has loaded. The recipe files leave these out.
  backLink?: ReactNode;
  markButtons?: ReactNode;
  error?: string | null;
}

function ingredientFlags(ingredient: CocktailIngredient): string[] {
  const flags: string[] = [];
  if (ingredient.required && !ingredient.optional) flags.push("Required");
  if (ingredient.optional) flags.push("Optional");
  if (ingredient.garnish) flags.push("Garnish");
  return flags;
}

export function RecipeArticle({ recipe, backLink, markButtons, error }: RecipeArticleProps) {
  const { source, attributions, references } = recipe;
  const details = [
    { label: "Preparation", value: recipe.method, icon: preparationIcons[recipe.method] },
    { label: "Glass", value: recipe.glass, icon: glassIcons[recipe.glass] },
    { label: "Served", value: recipe.servedOn },
    { label: "Garnish", value: recipe.garnish },
    { label: "Makes", value: recipe.servings && `${recipe.servings} servings` },
  ].filter(({ value }) => value && value !== unspecified);

  return (
    <article className="recipe-detail" aria-labelledby="recipe-title">
      {backLink}
      <header className="recipe-header">
        <p className="eyebrow">Cocktail recipe</p>
        <h1 id="recipe-title">{recipe.name}</h1>
        {recipe.tags.length > 0 && <p className="tag-list">{recipe.tags.join(" · ")}</p>}
        {markButtons}
      </header>
      {error && <p className="message message-error" role="alert">{error}</p>}

      <div className="recipe-meta">
        {details.map(({ label, value, icon }) => (
          <p key={label}><RecipeIcon path={icon} /><strong>{label}:</strong> {value}</p>
        ))}
      </div>

      <section aria-labelledby="ingredients-title">
        <h2 id="ingredients-title">Ingredients</h2>
        <ul className="recipe-ingredients">
          {recipe.ingredients.map((ingredient, index) => (
            <li key={`${ingredient.normalizedName}-${index}`}>
              <div>
                <strong>{ingredient.name}</strong>
                <div className="badge-list">
                  {ingredientFlags(ingredient).map((flag) => (
                    <span className="badge" key={flag}>{flag}</span>
                  ))}
                </div>
                {ingredient.note && <p className="ingredient-note">{ingredient.note}</p>}
              </div>
              <span>{formatIngredientAmount(ingredient)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title">Steps</h2>
        <ol className="recipe-steps">
          {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
      </section>

      {recipe.description && (
        <blockquote className="recipe-description">{recipe.description}</blockquote>
      )}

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
        <p>{source.reuseNote}</p>
      </section>
    </article>
  );
}
