import { Link } from "react-router-dom";
import { usePageTitle } from "../components/usePageTitle";
import { pages } from "../lib/pages";

export function PrivacyPage() {
  usePageTitle(pages["/privacy"].title);

  return (
    <main className="app-main">
      <article className="card privacy-page">
        <p className="eyebrow">Coupe</p>
        <h1>Privacy policy</h1>
        <p>Last updated December 24, 2026</p>
        <p>
          Coupe is a personal hobby project, not a commercial product or service. It suggests
          cocktails from the ingredients you own. It has no ads and no analytics, and it does not
          sell your data.
        </p>

        <h2>What Coupe stores</h2>
        <ul>
          <li>
            <strong>Your account.</strong> When you sign in with Google, Coupe receives
            and stores your name, email address, profile picture address, and Google account ID.
          </li>
          <li>
            <strong>What you save.</strong> The ingredients in your bar, and the recipes you mark
            as tried or favorite.
          </li>
          <li>
            <strong>Login records.</strong> When you log in, the login service records the time,
            your IP address, and your browser type.
          </li>
          <li>
            <strong>In your browser.</strong> Coupe keeps your login in your browser's storage so
            you stay logged in. Logging out removes it. The theme you pick in settings is also kept
            there, and stays until you clear your browser data.
          </li>
          <li>
            <strong>Without an account.</strong> Your bar and the recipes you mark are kept only in
            your browser's storage. If you then sign in to an account with nothing saved, they are
            copied to it and removed from your browser. Otherwise they stay there until you clear
            your browser data.
          </li>
          <li>
            <strong>Through an AI agent.</strong> When an AI agent asks Coupe for cocktails, the
            ingredients it sends are used only to answer. Coupe doesn't store them, and agents
            can't see your saved bar or your account.
          </li>
        </ul>

        <h2>How it is used</h2>
        <p>
          Your data is used only to log you in, keep your account secure, and show your
          ingredients and recipes. Coupe never gets your Google password and can't see anything
          else in your Google account.
        </p>

        <h2>Who handles it</h2>
        <p>
          Supabase runs the login service and database, in the United States. Cloudflare delivers
          the site, and Google handles Google sign-in. They process data to provide those
          services, under their own privacy policies. Your data is not shared with anyone else.
        </p>

        <h2>Google access</h2>
        <p>
          You can remove Coupe's access in your{" "}
          <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">
            Google account settings
          </a>
          . That does not delete what Coupe has stored.
        </p>

        <h2>Changes</h2>
        <p>If this policy changes, the new version and its date will appear on this page.</p>

        <p>
          <Link to="/">Go to Coupe</Link>
        </p>
      </article>
    </main>
  );
}
