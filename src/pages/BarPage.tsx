import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { IngredientCombobox } from "../components/IngredientCombobox";
import type { IngredientOption } from "../lib/recipes";
import {
  addBarIngredient,
  listBarIngredients,
  removeBarIngredient,
  type BarIngredientRow,
} from "../lib/bar";
import { supabase } from "../lib/supabase";

export function BarPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [ingredients, setIngredients] = useState<BarIngredientRow[]>([]);
  const [ingredientInput, setIngredientInput] = useState("");
  const [selectedIngredient, setSelectedIngredient] = useState<IngredientOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadIngredients = useCallback(async () => {
    if (!supabase || !userId) {
      setError("Your session is not available. Please log in again.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      setIngredients(await listBarIngredients(supabase));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your bar.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadIngredients();
  }, [loadIngredients]);

  const selectedIngredientIsDuplicate =
    selectedIngredient !== null &&
    ingredients.some((ingredient) => ingredient.normalized_name === selectedIngredient.value);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !selectedIngredient || selectedIngredientIsDuplicate) return;

    setSaving(true);
    setError(null);
    try {
      await addBarIngredient(supabase, userId, selectedIngredient.label);
      setIngredientInput("");
      setSelectedIngredient(null);
      await loadIngredients();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the ingredient.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id: string) {
    if (!supabase) return;
    setSaving(true);
    setError(null);
    try {
      await removeBarIngredient(supabase, id);
      await loadIngredients();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove the ingredient.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="bar-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your personal bar</p>
          <h1 id="bar-title">Ingredients I have</h1>
        </div>
        <Link className="button button-secondary" to="/suggestions">View suggestions</Link>
      </div>

      <form className="form-stack add-ingredient-form" onSubmit={handleAdd}>
        <label htmlFor="ingredient-name">Add an ingredient</label>
        <div className="form-row">
          <IngredientCombobox
            id="ingredient-name"
            value={ingredientInput}
            selectedValue={selectedIngredient?.value ?? null}
            onValueChange={(value) => {
              setIngredientInput(value);
              setSelectedIngredient(null);
            }}
            onSelect={(option) => {
              setIngredientInput(option.label);
              setSelectedIngredient(option);
            }}
            disabled={saving || !supabase}
            disabledValues={ingredients.map((ingredient) => ingredient.normalized_name)}
          />
          <button
            className="button"
            type="submit"
            disabled={
              saving || !supabase || !selectedIngredient || selectedIngredientIsDuplicate
            }
          >
            {saving ? "Saving…" : "Add"}
          </button>
        </div>
      </form>

      {selectedIngredientIsDuplicate && (
        <p className="message message-warning" role="alert">
          That ingredient is already in your bar.
        </p>
      )}
      {error && <p className="message message-error" role="alert">{error}</p>}
      {loading ? (
        <p>Loading your ingredients…</p>
      ) : ingredients.length === 0 ? (
        <div className="empty-state">
          <h2>Your bar is empty</h2>
          <p>Add an ingredient above to start finding cocktails.</p>
        </div>
      ) : (
        <ul className="ingredient-list" aria-label="Your bar ingredients">
          {ingredients.map((ingredient) => (
            <li key={ingredient.id}>
              <span>{ingredient.name}</span>
              <button
                className="button button-small button-secondary"
                type="button"
                onClick={() => void handleRemove(ingredient.id)}
                disabled={saving}
                aria-label={`Remove ${ingredient.name}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
