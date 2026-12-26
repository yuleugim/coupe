import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { rankCocktails } from "../lib/matching";
import { describeDifference } from "../lib/recipeDifference";
import { getOpenedFrom, isPlainClick, type PanelState, type RecipePageState } from "../lib/recipePanel";
import { getOtherVersions, type Cocktail } from "../lib/recipes";
import type { Bar } from "./useBar";

const countOthers = (count: number) => `${count} other ${count === 1 ? "version" : "versions"}`;

// On a card: which version it is, and how many more there are.
export function CardVersion({ recipe }: { recipe: Cocktail }) {
  if (!recipe.version) return null;
  const others = getOtherVersions(recipe).length;
  return (
    <p className="card-version">
      {recipe.version}
      {others > 0 && <> <span>· {countOthers(others)}</span></>}
    </p>
  );
}

// Under the name of a recipe, with a link down to the other versions.
export function VersionLine({ recipe }: { recipe: Cocktail }) {
  if (!recipe.version) return null;
  const others = getOtherVersions(recipe).length;
  return (
    <p className="version-line">
      <strong>{recipe.version}</strong>
      {others > 0 && (
        <>
          {" · "}
          <a
            href="#versions"
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              // The address and the history stay as they are, because a panel depends on them.
              event.preventDefault();
              const section = document.getElementById("versions");
              section?.scrollIntoView({ block: "start" });
              section?.focus({ preventScroll: true });
            }}
          >
            {countOthers(others)}
          </a>
        </>
      )}
    </p>
  );
}

interface OtherVersionsProps {
  recipe: Cocktail;
  // Missing in the recipe files, which are the same for everyone.
  bar?: Bar;
  heading: "h2" | "h3";
  inPanel?: boolean;
}

export function OtherVersions({ recipe, bar, heading: Heading, inPanel }: OtherVersionsProps) {
  const others = getOtherVersions(recipe);
  if (others.length === 0) return null;
  const names = bar && !bar.loading ? bar.ingredients.map(({ name }) => name) : undefined;

  return (
    <section id="versions" className="versions" aria-labelledby="versions-title" tabIndex={-1}>
      <Heading id="versions-title">Other versions</Heading>
      <ul>
        {others.map((other) => (
          <li key={other.id}>
            <div>
              <VersionLink id={other.id} inPanel={inPanel}>{other.version}</VersionLink>
              <p>{describeDifference(recipe, other)}</p>
            </div>
            {names && <VersionStatus recipe={other} barNames={names} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function VersionStatus({ recipe, barNames }: { recipe: Cocktail; barNames: string[] }) {
  const [{ ready, missingRequired }] = rankCocktails({ recipes: [recipe] }, barNames);
  return (
    <span className={ready ? "card-status card-status-ready" : "card-status"}>
      {ready ? "Ready to make" : `${missingRequired.length} missing`}
    </span>
  );
}

// Another version takes the place of this one, so Back leaves the drink in one step.
function VersionLink({ id, inPanel, children }: { id: string; inPanel?: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const openedFrom = getOpenedFrom(state);
  return (
    <Link
      to={`/recipes/${id}`}
      replace
      state={openedFrom && ({ openedFrom } satisfies RecipePageState)}
      onClick={(event) => {
        if (!inPanel || !isPlainClick(event)) return;
        event.preventDefault();
        // It isn't the one that "Pick for me" chose.
        const { picked, ...panel } = state as PanelState;
        navigate({ pathname, search }, { replace: true, state: { ...panel, panelRecipe: id } });
      }}
    >
      {children}
    </Link>
  );
}
