import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./components/AuthProvider";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { BarPage } from "./pages/BarPage";
import { LoginPage } from "./pages/LoginPage";
import { RecipeDetailPage } from "./pages/RecipeDetailPage";
import { SuggestionsPage } from "./pages/SuggestionsPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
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
