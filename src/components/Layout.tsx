import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppNotices } from "./AppNotices";
import { useAuth } from "./AuthProvider";
import { FeedbackButton } from "./FeedbackButton";
import { HomeIntro } from "./HomeIntro";
import { InstallButton } from "./InstallButton";
import { LicenseNotice } from "./LicenseNotice";
import { Settings } from "./Settings";

export function Layout() {
  const { user, isGuest, transferError, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const suggestionsPath = isGuest ? "/" : "/suggestions";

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
        <NavLink to={suggestionsPath} className="brand" aria-label="Coupe suggestions">
          Coupe
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to={suggestionsPath}>Suggestions</NavLink>
          <NavLink to="/bar">My bar</NavLink>
          <NavLink to="/agents">Agents</NavLink>
        </nav>
        <div className="header-actions">
          <InstallButton signedIn={Boolean(user)} />
          <Settings signedIn={Boolean(user)} />
          {user && (
            <button className="button button-secondary" type="button" onClick={handleSignOut}>
              Log out
            </button>
          )}
          {isGuest && (
            <Link className="button button-secondary" to="/login" state={{ from: location }}>
              Sign in
            </Link>
          )}
        </div>
      </header>
      <div className="app-notices">
        {(error || transferError) && (
          <p className="message message-error" role="alert">{error ?? transferError}</p>
        )}
        <AppNotices />
      </div>
      <main className="app-main">
        <Suspense
          fallback={
            <>
              {location.pathname === "/" && <HomeIntro />}
              <p>Loading recipes…</p>
            </>
          }
        >
          <Outlet />
        </Suspense>
        <FeedbackButton />
      </main>
      <footer className="app-footer">
        <p>Recipe data and attribution are provided by the sources linked on each recipe.</p>
        <LicenseNotice />
        <p className="footer-links">
          <Link to="/agents">Use with AI</Link>
          <Link to="/privacy">Privacy policy</Link>
        </p>
      </footer>
    </div>
  );
}
