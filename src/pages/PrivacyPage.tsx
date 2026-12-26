import { Link } from "react-router-dom";
import { FeedbackButton, FeedbackLink } from "../components/FeedbackButton";
import { usePageTitle } from "../components/usePageTitle";
import { pages } from "../lib/pages";
import { visitsToken } from "../lib/visits";

export function PrivacyPage() {
  usePageTitle(pages["/privacy"].title);

  return (
    <main className="app-main">
      <article className="card text-page">
        <p className="eyebrow">Coupe</p>
        <h1>Privacy policy</h1>
        <p>Last updated December 25, 2026</p>
        <p>
          Coupe is a personal hobby project, not a commercial product or service. It suggests
          cocktails from the ingredients you own. It has no ads, and it does not sell your data.
        </p>

        <h2>What Coupe stores</h2>
        <ul>
          <li>
            <strong>Your account.</strong> When you sign in with Google, Coupe receives
            and stores your name, email address, profile picture address, and Google account ID.
          </li>
          <li>
            <strong>What you save.</strong> The ingredients in your bar and on your shopping list,
            the recipes you mark as tried or favorite, and the ratings and notes you give them.
          </li>
          <li>
            <strong>Sign-in records.</strong> When you sign in, the sign-in service records the time,
            your IP address, and your browser type.
          </li>
          <li>
            <strong>In your browser.</strong> Coupe keeps your sign-in in your browser's storage so
            you stay signed in. Signing out removes it. The theme and measurements you pick in settings
            are also kept there, and stay until you clear your browser data.
          </li>
          <li>
            <strong>In the installed app.</strong> If you install Coupe, your device also keeps the
            app itself and a copy of your bar, shopping list, marks, ratings, and notes, so you can
            see them without a connection. Signing out removes that copy.
          </li>
          <li>
            <strong>Without an account.</strong> Your bar, your shopping list, the recipes you mark, and
            your ratings and notes are kept only in your browser's storage. If you then sign in to an account with nothing saved, they are
            copied to it and removed from your browser. Otherwise they stay there until you clear
            your browser data.
          </li>
          <li>
            <strong>Through an AI agent.</strong> When an AI agent asks Coupe for cocktails, the
            ingredients it sends are used only to answer, and Coupe doesn't store them. It can't see
            your account or anything you saved unless you connect it.
          </li>
          <li>
            <strong>Agents you connect.</strong> If you allow an AI agent to use your account, it
            can see and change your bar, your shopping list, which cocktails you marked as tried or
            favorite, and your ratings and notes. It can also see your name, email address, and
            profile picture. Coupe stores which agents you connected, and keeps a record of what they
            change so you can undo it. For a rating or note, the record holds the old and the new
            one, even if you delete it yourself. Each change is deleted from the record after 30
            days.
          </li>
          <li>
            <strong>In backups.</strong> A copy of the database is made every week and kept on GitHub
            for up to 12 weeks, so your data can be restored if something goes wrong. It holds your
            email address, Google account ID, bar, shopping list, marks, ratings, and notes. What you
            delete can stay in those copies for that long.
          </li>
          <li>
            <strong>When something breaks.</strong> If a page runs into an unexpected error, your
            browser tells Coupe the kind of error, where in Coupe's code it happened, the kind of
            page, your browser and operating system, and Coupe's version. When saving or an AI
            agent's request fails, Coupe notes what kind of request it was and why. These notes never
            contain your name, email address, login, or anything you saved, and are deleted after 7
            days.
          </li>
          {visitsToken && (
            <li>
              <strong>Visits.</strong> Coupe uses Cloudflare Web Analytics to count visits and
              measure how fast pages load. Your browser sends Cloudflare the page's address, the site
              you came from, load times, and your browser type, and sees your IP address as with any
              request. Coupe gets totals, such as visits for each page and country. It uses no
              cookies and doesn't follow you to other sites.
            </li>
          )}
        </ul>

        <h2>How it is used</h2>
        <p>
          Your data is used only to sign you in, keep your account secure, and show your
          ingredients, shopping list, recipes, ratings, and notes. Coupe never gets your Google password and can't see anything
          else in your Google account.
        </p>

        <h2>Who handles it</h2>
        <p>
          Supabase runs the sign-in service and database, in the United States. Cloudflare delivers
          the site, Google handles Google sign-in, and GitHub keeps the weekly backups. They process
          data to provide those services, under their own privacy policies. Your data is not shared with anyone else, except
          with AI agents that you connect yourself.
        </p>

        <h2>Connected agents</h2>
        <p>
          An agent gets access only after you approve it. What it sees, including your notes, goes to the company that runs
          it, such as Anthropic for Claude or OpenAI for ChatGPT, under that company's own privacy
          policy. You can disconnect an agent under{" "}
          <Link to="/connected-agents">Connected agents</Link> in Coupe's settings. It then loses
          access to your account right away, but the company may keep what the agent already saw.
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
        <p className="phone-only"><FeedbackLink /></p>
      </article>
      <FeedbackButton />
    </main>
  );
}
