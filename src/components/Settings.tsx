import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { chooseMeasures, type Measures } from "../lib/measures";
import { chooseTheme, currentThemeChoice, type Theme, type ThemeChoice } from "../lib/theme";
import { ErrorMessage } from "./ErrorMessage";
import { useDropdown } from "./useDropdown";
import { useMeasures } from "./useMeasures";

const themes: { value: ThemeChoice; name: string; swatches: Theme[] }[] = [
  { value: "system", name: "Match my device", swatches: ["light", "dark"] },
  { value: "light", name: "Light", swatches: ["light"] },
  { value: "dark", name: "Dark", swatches: ["dark"] },
  { value: "cyberpunk", name: "Cyberpunk", swatches: ["cyberpunk"] },
];

const measureOptions: { value: Measures; name: string }[] = [
  { value: "original", name: "As written" },
  { value: "metric", name: "Metric (ml)" },
  { value: "imperial", name: "Imperial (oz)" },
];

interface SettingsPanelProps {
  signedIn: boolean;
  onLeave: () => void;
  // Where the settings are a submenu: shows an X that goes back to the menu. The
  // panel took the place of what was tapped, so the keyboard continues in it.
  onBack?: () => void;
}

// On phones it opens from HeaderMenu instead of its own button.
export function Settings({ signedIn }: { signedIn: boolean }) {
  const { open, setOpen, container, button } = useDropdown();

  return (
    <div className="settings" ref={container}>
      <button
        ref={button}
        className="button button-secondary icon-button"
        type="button"
        aria-label="Settings"
        title="Settings"
        aria-expanded={open}
        aria-controls="settings-panel"
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
          <circle cx="16" cy="7" r="3" />
          <circle cx="8" cy="17" r="3" />
        </svg>
      </button>
      {open && <SettingsPanel signedIn={signedIn} onLeave={() => setOpen(false)} />}
    </div>
  );
}

export function SettingsPanel({ signedIn, onLeave, onBack }: SettingsPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const [theme, setTheme] = useState(currentThemeChoice);
  const measures = useMeasures();
  const [error, setError] = useState<string | null>(null);

  const isSubmenu = Boolean(onBack);
  useEffect(() => {
    if (isSubmenu) panel.current?.focus({ preventScroll: true });
  }, [isSubmenu]);

  function save(choose: () => void) {
    setError(null);
    try {
      choose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your settings.");
    }
  }

  function handleTheme(choice: ThemeChoice) {
    setTheme(choice);
    save(() => chooseTheme(choice));
  }

  return (
    <section
      ref={panel}
      id="settings-panel"
      className="settings-panel"
      aria-labelledby="settings-title"
      tabIndex={-1}
    >
      <div className="settings-heading">
        <h2 id="settings-title">Settings</h2>
        {onBack && (
          <button
            className="button button-secondary icon-button"
            type="button"
            aria-label="Back to menu"
            title="Back to menu"
            onClick={onBack}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <fieldset className="setting-choices">
        <legend>Theme</legend>
        {themes.map(({ value, name, swatches }) => (
          <label key={value} className="setting-choice">
            <input
              type="radio"
              name="theme"
              value={value}
              checked={theme === value}
              onChange={() => handleTheme(value)}
            />
            <span className="setting-choice-name">{name}</span>
            <span className="theme-swatches" aria-hidden="true">
              {swatches.map((swatch) => (
                <span key={swatch} className="theme-swatch" data-theme={swatch} />
              ))}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="setting-choices">
        <legend>Measurements</legend>
        {measureOptions.map(({ value, name }) => (
          <label key={value} className="setting-choice">
            <input
              type="radio"
              name="measures"
              value={value}
              checked={measures === value}
              onChange={() => save(() => chooseMeasures(value))}
            />
            <span className="setting-choice-name">{name}</span>
          </label>
        ))}
      </fieldset>
      {error ? (
        <ErrorMessage>{error}</ErrorMessage>
      ) : (
        <p className="settings-note">Saved in this browser only.</p>
      )}
      {signedIn && (
        <p className="settings-link">
          <Link to="/connected-agents" onClick={onLeave}>Connected agents</Link>
        </p>
      )}
    </section>
  );
}
