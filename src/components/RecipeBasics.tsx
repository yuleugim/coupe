import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { stepsUseOtherMeasures } from "../lib/measures";
import { unspecified, type Cocktail, type CocktailIngredient } from "../lib/recipes";
import {
  chosenServings,
  countServings,
  recipeSize,
  rememberServings,
  showServings,
  stepsGiveAmounts,
} from "../lib/servings";
import { MakeYourOwn } from "./MakeYourOwn";
import { glassIcons, preparationIcons, RecipeIcon } from "./RecipeIcon";
import { Mixing } from "./MixingView";
import { ServingsControl } from "./ServingsControl";
import { useMeasures } from "./useMeasures";

function ingredientFlags(ingredient: CocktailIngredient): string[] {
  const flags: string[] = [];
  if (ingredient.required && !ingredient.optional) flags.push("Required");
  if (ingredient.optional) flags.push("Optional");
  if (ingredient.garnish) flags.push("Garnish");
  return flags;
}

const never = () => () => {};
// The recipe files are made without a browser, where the control can't work.
const useIsInBrowser = () => useSyncExternalStore(never, () => true, () => false);

interface RecipeBasicsProps {
  recipe: Cocktail;
  // One level below the recipe's name.
  heading: "h2" | "h3";
  // What isn't in the bar. The recipe files leave it out.
  missing?: ReactNode;
}

// What you need to make the drink, shown on the recipe page and in the panel.
export function RecipeBasics(props: RecipeBasicsProps) {
  // Each recipe starts at its own number of servings.
  return <Basics key={props.recipe.id} {...props} />;
}

function Basics({ recipe, heading: Heading, missing }: RecipeBasicsProps) {
  const measures = useMeasures();
  const inBrowser = useIsInBrowser();
  const size = recipeSize(recipe);
  const [servings, setServings] = useState(() => chosenServings(recipe.id) ?? size.servings);
  const scaled = servings !== size.servings;
  useEffect(() => rememberServings(recipe.id, servings), [recipe.id, servings]);

  const ingredients = recipe.ingredients.map((ingredient) => ({
    ingredient,
    shown: showServings(ingredient, measures, size, servings),
  }));
  const details = [
    { label: "Preparation", value: recipe.method, icon: preparationIcons[recipe.method] },
    { label: "Glass", value: recipe.glass, icon: glassIcons[recipe.glass] },
    { label: "Served", value: recipe.servedOn },
    {
      label: "Garnish",
      // Such as "6 lime wheels", which are for all the servings together.
      value: scaled && size.servings > 1 && /\d/.test(recipe.garnish)
        ? `${recipe.garnish} (for ${countServings(size.servings, size.counts)})`
        : recipe.garnish,
    },
    // The servings control says it instead.
    { label: "Makes", value: !inBrowser && recipe.servings && countServings(recipe.servings, "serving") },
  ].filter(({ value }) => value && value !== unspecified);

  function stepsNote(steps: string[]): string | null {
    if (scaled && stepsGiveAmounts(steps)) {
      const counted = size.counts === "batch" ? "batches" : "servings";
      return `Amounts in the steps are as the source wrote them, and don't change with the ${counted}.`;
    }
    return stepsUseOtherMeasures(steps, measures)
      ? "Amounts in the steps are as the source wrote them."
      : null;
  }
  const note = stepsNote(recipe.steps);

  return (
    <>
      <div className="recipe-meta">
        {details.map(({ label, value, icon }) => (
          <p key={label}><RecipeIcon path={icon} /><strong>{label}:</strong> {value}</p>
        ))}
      </div>

      <section aria-labelledby="ingredients-title">
        <div className="recipe-section-heading">
          <Heading id="ingredients-title">Ingredients</Heading>
          {inBrowser && <ServingsControl size={size} servings={servings} onChange={setServings} />}
        </div>
        <ul className="recipe-ingredients">
          {ingredients.map(({ ingredient, shown }, index) => (
            <li key={`${ingredient.normalizedName}-${index}`}>
              <div>
                <strong>{ingredient.name}</strong>
                {ingredient.variant && (
                  <p className="ingredient-variant">
                    Recipe specifies <strong>{ingredient.variant}</strong>
                  </p>
                )}
                <div className="badge-list">
                  {ingredientFlags(ingredient).map((flag) => (
                    <span className="badge" key={flag}>{flag}</span>
                  ))}
                </div>
                {shown.note && <p className="ingredient-note">{shown.note}</p>}
                <MakeYourOwn ingredient={ingredient} />
              </div>
              <span>{shown.amount}</span>
            </li>
          ))}
        </ul>
        {missing}
      </section>

      <section aria-labelledby="steps-title">
        <div className="recipe-section-heading">
          <Heading id="steps-title">Steps</Heading>
          {inBrowser && (
            <Mixing
              recipe={recipe}
              servings={servings}
              onRestoreServings={setServings}
              ingredients={ingredients}
              details={details.filter(({ label }) => label !== "Preparation")}
              stepNote={(step) => stepsNote([step])}
            />
          )}
        </div>
        <ol className="recipe-steps">
          {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        {note && <p className="steps-note">{note}</p>}
      </section>

      {recipe.description && (
        <blockquote className="recipe-description">{recipe.description}</blockquote>
      )}
    </>
  );
}
