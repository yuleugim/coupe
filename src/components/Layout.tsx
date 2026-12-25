import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { readGuestRecord } from "../lib/guestStorage";
import { AppNotices } from "./AppNotices";
import { useAuth } from "./AuthProvider";
import { ErrorMessage } from "./ErrorMessage";
import { FeedbackButton, FeedbackLink } from "./FeedbackButton";
import { HeaderMenu } from "./HeaderMenu";
import { BrandName, HomeIntro } from "./HomeIntro";
import { InstallButton } from "./InstallButton";
import { LicenseNotice } from "./LicenseNotice";
import { Settings } from "./Settings";

export function Layout() {
  const { user, isGuest, transferError, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const suggestionsPath = isGuest ? "/" : "/suggestions";
  const pages = [
    { to: suggestionsPath, name: "Suggestions" },
    { to: "/bar", name: "My bar" },
    { to: "/agents", name: "Agents" },
  ];

  async function handleSignOut() {
    setError(null);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <NavLink to={suggestionsPath} className="brand" aria-label="Coupe suggestions">
          <BrandName />
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          {pages.map(({ to, name }) => <NavLink key={to} to={to}>{name}</NavLink>)}
        </nav>
        <div className="header-actions">
          <InstallButton signedIn={Boolean(user)} />
          <Settings signedIn={Boolean(user)} />
          {user && (
            <button className="button button-secondary account-button" type="button" onClick={handleSignOut}>
              Sign out
            </button>
          )}
          {isGuest && (
            <Link className="button button-secondary account-button" to="/login" state={{ from: location }}>
              Sign in
            </Link>
          )}
          <HeaderMenu
            pages={pages}
            signedIn={Boolean(user)}
            isGuest={isGuest}
            onSignOut={() => void handleSignOut()}
          />
        </div>
      </header>
      <div className="app-notices">
        {(error || transferError) && (
          <ErrorMessage>{error ?? transferError}</ErrorMessage>
        )}
        <AppNotices />
      </div>
      <main className="app-main">
        <Suspense
          fallback={
            <>
              {location.pathname === "/" && (
                <HomeIntro short={readGuestRecord().ingredients.length > 0} />
              )}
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
          <span className="phone-only"><FeedbackLink /></span>
        </p>
      </footer>
    </div>
  );
}
