import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { stepsUseOtherMeasures } from "../lib/measures";
import { unspecified, type Cocktail } from "../lib/recipes";
import {
  chosenServings,
  countServings,
  recipeSize,
  rememberServings,
  showServings,
  stepsGiveAmounts,
} from "../lib/servings";
import { ErrorMessage } from "./ErrorMessage";
import { IngredientName } from "./IngredientName";
import { MakeYourOwn } from "./MakeYourOwn";
import { glassIcons, preparationIcons, RecipeIcon } from "./RecipeIcon";
import { Mixing } from "./MixingView";
import { ServingsControl } from "./ServingsControl";
import { useMeasures } from "./useMeasures";

const never = () => () => {};
// The recipe files are made without a browser, where the control can't work.
const useIsInBrowser = () => useSyncExternalStore(never, () => true, () => false);

interface RecipeBasicsProps {
  recipe: Cocktail;
  // One level below the recipe's name.
  heading: "h2" | "h3";
  // What only works once Coupe has loaded. The recipe files leave these out.
  markButtons?: ReactNode;
  ownNotes?: ReactNode;
  missing?: ReactNode;
  error?: string | null;
}

// Everything to press, and below it what you need to make the drink. Shown on the
// recipe page and in the panel.
export function RecipeBasics(props: RecipeBasicsProps) {
  // Each recipe starts at its own number of servings.
  return <Basics key={props.recipe.id} {...props} />;
}

function Basics({
  recipe,
  heading: Heading,
  markButtons,
  ownNotes,
  missing,
  error,
}: RecipeBasicsProps) {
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

  let stepsNote: string | null = null;
  if (scaled && stepsGiveAmounts(recipe.steps)) {
    const counted = size.counts === "batch" ? "batches" : "servings";
    stepsNote = `Amounts in the steps are as the source wrote them, and don't change with the ${counted}.`;
  } else if (stepsUseOtherMeasures(recipe.steps, measures)) {
    stepsNote = "Amounts in the steps are as the source wrote them.";
  }

  return (
    <>
      {inBrowser && (
        <div className="recipe-controls">
          <div className="recipe-actions">
            <Mixing
              recipe={recipe}
              servings={servings}
              onRestoreServings={setServings}
              ingredients={ingredients}
              details={details.filter(({ label }) => label !== "Preparation")}
              stepsNote={stepsNote}
            />
            {markButtons}
          </div>
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <ServingsControl size={size} servings={servings} onChange={setServings} />
          {missing}
          {/* Last, because it is tall and only comes up once Tried is on. */}
          {ownNotes}
        </div>
      )}

      <div className="recipe-meta">
        {details.map(({ label, value, icon }) => (
          <p key={label}><RecipeIcon path={icon} /><strong>{label}:</strong> {value}</p>
        ))}
      </div>

      {/* Side by side on the recipe page, where there is room. */}
      <div className="recipe-columns">
        <section aria-labelledby="ingredients-title">
          <Heading id="ingredients-title">Ingredients</Heading>
          <ul className="recipe-ingredients">
            {ingredients.map(({ ingredient, shown }, index) => (
              <li key={`${ingredient.normalizedName}-${index}`}>
                <span>{shown.amount}</span>
                <div>
                  <IngredientName ingredient={ingredient} />
                  {ingredient.variant && (
                    <p className="ingredient-variant">
                      Recipe specifies <strong>{ingredient.variant}</strong>
                    </p>
                  )}
                  {shown.note && <p className="ingredient-note">{shown.note}</p>}
                  <MakeYourOwn ingredient={ingredient} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="steps-title">
          <Heading id="steps-title">Steps</Heading>
          <ol className="recipe-steps">
            {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
          {stepsNote && <p className="steps-note">{stepsNote}</p>}
        </section>
      </div>

      {recipe.description && (
        <blockquote className="recipe-description">{recipe.description}</blockquote>
      )}
    </>
  );
}
