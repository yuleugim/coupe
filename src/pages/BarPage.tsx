import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { AddIngredientForm, BarIngredientList } from "../components/BarEditor";
import { ErrorMessage } from "../components/ErrorMessage";
import { NextIngredients } from "../components/NextIngredients";
import { ShoppingList } from "../components/ShoppingList";
import { useBar } from "../components/useBar";
import { usePageTitle } from "../components/usePageTitle";
import { pages } from "../lib/pages";

export function BarPage() {
  const { isGuest } = useAuth();
  const location = useLocation();
  const bar = useBar();
  usePageTitle(pages["/bar"].title);

  return (
    <section aria-labelledby="bar-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your personal bar</p>
          <h1 id="bar-title">Ingredients I have</h1>
        </div>
        <Link className="button button-secondary" to="/suggestions">View suggestions</Link>
      </div>

      {isGuest && (
        <p className="message message-warning" role="note">
          Your bar is saved only in this browser. Clearing your browser data erases it, and some
          browsers do that on their own after a while.{" "}
          <Link to="/login" state={{ from: location }}>Sign in</Link> to keep it and use it on all
          your devices.
        </p>
      )}

      <AddIngredientForm bar={bar} />
      {bar.error && <ErrorMessage>{bar.error}</ErrorMessage>}
      {bar.loading ? (
        <p>Loading your ingredients…</p>
      ) : (
        <>
          {/* Also when the bar is empty, and in one place so that Undo stays. */}
          <NextIngredients bar={bar} />
          <ShoppingList bar={bar} />
          {bar.ingredients.length === 0 ? (
            <div className="empty-state">
              <h2>Your bar is empty</h2>
              <p>Add an ingredient above to start finding cocktails.</p>
            </div>
          ) : (
            <BarIngredientList bar={bar} />
          )}
        </>
      )}
      {!isGuest && (
        <p className="bar-agents-link">
          <Link to="/connected-agents">Connected agents and their recent changes</Link>
        </p>
      )}
    </section>
  );
}
