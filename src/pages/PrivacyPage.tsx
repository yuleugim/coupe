import { Link } from "react-router-dom";
import { sourceCodeUrl } from "../lib/sourceCode";

export function PrivacyPage() {
  return (
    <main className="app-main">
      <article className="card privacy-page">
        <p className="eyebrow">Coupe</p>
        <h1>Privacy policy</h1>
        <p>Last updated December 23, 2026</p>
        <p>
          Coupe is a small, non-commercial app that suggests cocktails from the ingredients you
          own. It has no ads and no analytics, and it does not sell your data.
        </p>

        <h2>What Coupe stores</h2>
        <ul>
          <li>
            <strong>Your account.</strong> If you sign in with Google, Coupe receives your name,
            email address, profile picture address, and Google account ID. If you log in with
            email, it stores your email address and a scrambled (hashed) password.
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
            you stay logged in. Logging out removes it.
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

        <h2>Deleting your data</h2>
        <p>
          Your data is kept until you ask for your account to be deleted, which also deletes your
          saved ingredients and recipes. To ask, or to get a copy of your data, use the contact
          email shown when you choose Coupe's name on Google's sign-in screen.
          {sourceCodeUrl && (
            <>
              {" "}You can also{" "}
              <a href={`${sourceCodeUrl}/issues`} target="_blank" rel="noreferrer">
                open an issue on GitHub
              </a>
              . Issues are public, so leave your email address out of them.
            </>
          )}
        </p>
        <p>
          You can also remove Coupe's access in your{" "}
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
