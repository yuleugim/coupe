import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";

export function ProtectedRoute() {
  const { user, isGuest, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <main className="app-main"><p>Loading your session…</p></main>;
  }

  if (!user && !isGuest) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
