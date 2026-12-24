import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./components/AuthProvider";
import { Layout } from "./components/Layout";
import { ScrollPosition } from "./components/ScrollPosition";
import { SessionGate } from "./components/SessionGate";
import { AgentsPage } from "./pages/AgentsPage";
import { ConnectedAgentsPage } from "./pages/ConnectedAgentsPage";
import { ConnectPage } from "./pages/ConnectPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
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

// For guests, the suggestions are the home page.
function Suggestions() {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const address = user ? "/suggestions" : "/";
  if (pathname !== address) return <Navigate to={{ pathname: address, search }} replace />;
  return <SuggestionsPage />;
}

function Agents() {
  const { user } = useAuth();
  return <AgentsPage signedIn={Boolean(user)} />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollPosition />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route element={<SessionGate />}>
            <Route path="/connect" element={<ConnectPage />} />
            <Route element={<Layout />}>
              <Route path="/bar" element={<BarPage />} />
              <Route path="/connected-agents" element={<ConnectedAgentsPage />} />
              <Route path="/" element={<Suggestions />} />
              <Route path="/suggestions" element={<Suggestions />} />
              <Route path="/recipes/:recipeId" element={<RecipeDetailPage />} />
              <Route path="/agents" element={<Agents />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
