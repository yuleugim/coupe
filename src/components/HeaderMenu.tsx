import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { FeedbackLink } from "./FeedbackButton";
import { SettingsPanel } from "./Settings";
import { useDropdown } from "./useDropdown";

interface Props {
  pages: { to: string; name: string }[];
  signedIn: boolean;
  isGuest: boolean;
  onSignOut: () => void;
}

// Everything in the header except the install button, on phones. styles.css
// shows either this or the tabs and buttons themselves.
export function HeaderMenu({ pages, signedIn, isGuest, onSignOut }: Props) {
  const { open, setOpen, container, button } = useDropdown();
  const [inSettings, setInSettings] = useState(false);
  const location = useLocation();
  const settingsItem = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  function backToMenu() {
    // The item has to be there again before it can get the focus back.
    flushSync(() => setInSettings(false));
    settingsItem.current?.focus({ preventScroll: true });
  }

  return (
    <div className="header-menu" ref={container}>
      <button
        ref={button}
        className="button button-secondary icon-button"
        type="button"
        aria-label="Menu"
        title="Menu"
        aria-expanded={open}
        aria-controls={inSettings ? "settings-panel" : "header-menu-panel"}
        onClick={() => {
          setInSettings(false);
          setOpen(!open);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {/* Not an X while open: the one in the settings goes back instead of closing. */}
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && inSettings && <SettingsPanel signedIn={signedIn} onLeave={close} onBack={backToMenu} />}
      {open && !inSettings && (
        <div id="header-menu-panel" className="header-menu-panel">
          <nav aria-label="Menu">
            {pages.map(({ to, name }) => (
              <NavLink key={to} to={to} onClick={close}>{name}</NavLink>
            ))}
          </nav>
          <div className="header-menu-more">
            <button ref={settingsItem} type="button" onClick={() => setInSettings(true)}>
              Settings
            </button>
            <FeedbackLink onClick={close} />
            {signedIn && (
              <button
                type="button"
                onClick={() => {
                  close();
                  onSignOut();
                }}
              >
                Sign out
              </button>
            )}
            {isGuest && <Link to="/login" state={{ from: location }}>Sign in</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
