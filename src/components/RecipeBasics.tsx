import { showMeasures, stepsUseOtherMeasures } from "../lib/measures";
import { unspecified, type Cocktail, type CocktailIngredient } from "../lib/recipes";
import { MakeYourOwn } from "./MakeYourOwn";
import { glassIcons, preparationIcons, RecipeIcon } from "./RecipeIcon";
import { useMeasures } from "./useMeasures";

function ingredientFlags(ingredient: CocktailIngredient): string[] {
  const flags: string[] = [];
  if (ingredient.required && !ingredient.optional) flags.push("Required");
  if (ingredient.optional) flags.push("Optional");
  if (ingredient.garnish) flags.push("Garnish");
  return flags;
}

interface RecipeBasicsProps {
  recipe: Cocktail;
  // One level below the recipe's name.
  heading: "h2" | "h3";
}

// What you need to make the drink, shown on the recipe page and in the panel.
export function RecipeBasics({ recipe, heading: Heading }: RecipeBasicsProps) {
  const measures = useMeasures();
  const ingredients = recipe.ingredients.map((ingredient) => ({
    ingredient,
    shown: showMeasures(ingredient, measures),
  }));
  const details = [
    { label: "Preparation", value: recipe.method, icon: preparationIcons[recipe.method] },
    { label: "Glass", value: recipe.glass, icon: glassIcons[recipe.glass] },
    { label: "Served", value: recipe.servedOn },
    { label: "Garnish", value: recipe.garnish },
    { label: "Makes", value: recipe.servings && `${recipe.servings} servings` },
  ].filter(({ value }) => value && value !== unspecified);

  return (
    <>
      <div className="recipe-meta">
        {details.map(({ label, value, icon }) => (
          <p key={label}><RecipeIcon path={icon} /><strong>{label}:</strong> {value}</p>
        ))}
      </div>

      <section aria-labelledby="ingredients-title">
        <Heading id="ingredients-title">Ingredients</Heading>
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
      </section>

      <section aria-labelledby="steps-title">
        <Heading id="steps-title">Steps</Heading>
        <ol className="recipe-steps">
          {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        {stepsUseOtherMeasures(recipe.steps, measures) && (
          <p className="steps-note">Amounts in the steps are as the source wrote them.</p>
        )}
      </section>

      {recipe.description && (
        <blockquote className="recipe-description">{recipe.description}</blockquote>
      )}
    </>
  );
}
