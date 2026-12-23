import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { LicenseNotice } from "./LicenseNotice";

export function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not log out.");
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <NavLink to="/suggestions" className="brand" aria-label="Coupe suggestions">
          Coupe
        </NavLink>
        {user && (
          <nav className="main-nav" aria-label="Main navigation">
            <NavLink to="/suggestions">Suggestions</NavLink>
            <NavLink to="/bar">My bar</NavLink>
          </nav>
        )}
        {user && (
          <button className="button button-secondary" type="button" onClick={handleSignOut}>
            Log out
          </button>
        )}
      </header>
      {error && <p className="message message-error" role="alert">{error}</p>}
      <main className="app-main">
        <Suspense fallback={<p>Loading recipes…</p>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="app-footer">
        <p>Recipe data and attribution are provided by the sources linked on each recipe.</p>
        <LicenseNotice />
        <p><Link to="/privacy">Privacy policy</Link></p>
      </footer>
    </div>
  );
}
