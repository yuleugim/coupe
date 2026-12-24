import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { HomePlaceholder } from "./HomeIntro";

// Waits until it is known whether someone is signed in. Everyone may continue,
// but a failed sign-in goes to the login page, which explains it.
export function SessionGate() {
  const { user, isGuest, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    if (location.pathname === "/") return <HomePlaceholder />;
    return <main className="app-main"><p>Loading your session…</p></main>;
  }

  if (!user && !isGuest) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
