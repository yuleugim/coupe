// Coupe includes AGPL-3.0 recipe data, so a public site must link to the code
// it runs. Set VITE_SOURCE_CODE_URL to the public repository when deploying.
const configuredUrl: string | undefined = import.meta.env.VITE_SOURCE_CODE_URL;

export const sourceCodeUrl = configuredUrl?.startsWith("https://") ? configuredUrl : null;

// Every change to a recipe's file, on GitHub.
export const recipeHistoryUrl = (id: string) =>
  sourceCodeUrl && `${sourceCodeUrl.replace(/\/$/, "")}/commits/main/data/recipes/${id}.json`;
