import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./components/AuthProvider";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { PrivacyPage } from "./pages/PrivacyPage";

// These pages need the recipe catalog, which is large, so it loads separately
// and the login page does not wait for it.
const BarPage = lazy(() => import("./pages/BarPage").then((page) => ({ default: page.BarPage })));
const RecipeDetailPage = lazy(() =>
  import("./pages/RecipeDetailPage").then((page) => ({ default: page.RecipeDetailPage })),
);
const SuggestionsPage = lazy(() =>
  import("./pages/SuggestionsPage").then((page) => ({ default: page.SuggestionsPage })),
);

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/bar" element={<BarPage />} />
              <Route path="/suggestions" element={<SuggestionsPage />} />
              <Route path="/recipes/:recipeId" element={<RecipeDetailPage />} />
            </Route>
          </Route>
          <Route path="/" element={<Navigate to="/suggestions" replace />} />
          <Route path="*" element={<Navigate to="/suggestions" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
