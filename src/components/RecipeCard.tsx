import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import type { RecipeMatch } from "../lib/matching";
import type { RecipePageState } from "../lib/recipePanel";
import { unspecified, type Cocktail } from "../lib/recipes";
import { CardGlass, preparationIcons, RecipeIcon } from "./RecipeIcon";
import { CardTastingNotes } from "./TastingNotes";
import { CardVersion } from "./Versions";

function CardDetails({ recipe }: { recipe: Cocktail }) {
  const details = [
    { label: "Preparation", value: recipe.method, icon: preparationIcons[recipe.method] },
    // Drawn large in the corner instead
    { label: "Glass", value: recipe.glass, icon: undefined },
  ].filter(({ value }) => value !== unspecified);
  if (details.length === 0) return null;

  return (
    <ul className="card-details" aria-label="Preparation and glass">
      {details.map(({ label, value, icon }) => (
        <li key={label}><RecipeIcon path={icon} />{value}</li>
      ))}
    </ul>
  );
}

interface RecipeCardProps {
  match: RecipeMatch;
  heading: "h2" | "h3";
  // Replaces the status, in a list that explains what is missing itself.
  status?: string;
  // The tasting notes the list is filtered by.
  pickedNotes?: string[];
  // What to do differently, because of the filters.
  hints?: string[];
  markButtons: ReactNode;
  // Opens the recipe in a panel. Without it, the card goes to the recipe's page.
  onOpen?: (event: MouseEvent, recipeId: string) => void;
  // For that page.
  linkState?: RecipePageState;
}

export function RecipeCard({
  match,
  heading: Heading,
  status,
  pickedNotes,
  hints = [],
  markButtons,
  onOpen,
  linkState,
}: RecipeCardProps) {
  const { recipe, ready, missingRequired, missingOptional } = match;
  const isReady = ready && status === undefined;

  return (
    <article className="card suggestion-card">
      <Heading>
        <Link
          className="card-link"
          to={`/recipes/${recipe.id}`}
          state={linkState}
          aria-haspopup={onOpen && "dialog"}
          onClick={onOpen && ((event) => onOpen(event, recipe.id))}
        >
          {recipe.name}
        </Link>
      </Heading>
      <CardVersion recipe={recipe} />
      <CardTastingNotes notes={recipe.tastingNotes} picked={pickedNotes} />
      <CardDetails recipe={recipe} />
      {missingRequired.length > 0 && (
        <p><strong>Missing:</strong> {missingRequired.join(", ")}</p>
      )}
      {missingOptional.length > 0 && (
        <p className="optional-note"><strong>Optional:</strong> {missingOptional.join(", ")}</p>
      )}
      {hints.map((hint) => <p key={hint}>{hint}</p>)}
      <div className="suggestion-footer">
        <span className={isReady ? "card-status card-status-ready" : "card-status"}>
          {status ?? (ready ? "Ready to make" : `${missingRequired.length} missing`)}
        </span>
        {markButtons}
        <CardGlass glass={recipe.glass} ice={recipe.ice} />
      </div>
    </article>
  );
}
