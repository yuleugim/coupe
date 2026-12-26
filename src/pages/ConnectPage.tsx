import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { ErrorMessage } from "../components/ErrorMessage";
import { FeedbackButton, FeedbackLink } from "../components/FeedbackButton";
import { usePageTitle } from "../components/usePageTitle";
import { findAgent, type KnownAgent } from "../lib/agents";
import { leaveSite } from "../lib/leaveSite";
import { pages } from "../lib/pages";
import { requireSupabase } from "../lib/supabase";

type Request =
  | { state: "loading" | "expired" | "refused" | "leaving" }
  | { state: "asking"; agent: KnownAgent };

// Supabase sends people here when an AI agent asks for access to their account.
export function ConnectPage() {
  usePageTitle(pages["/connect"].title);
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const authorizationId = searchParams.get("authorization_id");
  const userId = user?.id;
  const [request, setRequest] = useState<Request>({ state: "loading" });
  const [answering, setAnswering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function goBackToAgent(address: string) {
    if (!findAgent(address)) {
      setRequest({ state: "refused" });
      return;
    }
    setRequest({ state: "leaving" });
    leaveSite(address);
  }

  useEffect(() => {
    if (!userId) return;
    if (!authorizationId) {
      setRequest({ state: "expired" });
      return;
    }

    let active = true;
    requireSupabase()
      .auth.oauth.getAuthorizationDetails(authorizationId)
      .then(({ data }) => {
        if (!active) return;
        if (!data) {
          setRequest({ state: "expired" });
        } else if ("redirect_url" in data) {
          // They approved this agent before.
          goBackToAgent(data.redirect_url);
        } else {
          const agent = findAgent(data.redirect_uri);
          setRequest(agent ? { state: "asking", agent } : { state: "refused" });
        }
      })
      .catch(() => {
        if (active) setRequest({ state: "expired" });
      });
    return () => {
      active = false;
    };
  }, [authorizationId, userId]);

  async function answer(allow: boolean) {
    if (!authorizationId) return;
    setAnswering(true);
    setError(null);
    const { oauth } = requireSupabase().auth;
    const options = { skipBrowserRedirect: true };
    try {
      const { data, error: answerError } = allow
        ? await oauth.approveAuthorization(authorizationId, options)
        : await oauth.denyAuthorization(authorizationId, options);
      if (answerError) throw answerError;
      if (!data) throw new Error("Supabase sent no address to go back to.");
      goBackToAgent(data.redirect_url);
    } catch {
      setError("That didn't work. Try again, or start again from your agent.");
      setAnswering(false);
    }
  }

  return (
    <main className="app-main login-page">
      <section className="card auth-card" aria-labelledby="connect-title">
        <p className="eyebrow">Coupe</p>
        {!user ? (
          <>
            <h1 id="connect-title">Connect your agent</h1>
            <p>
              An AI agent wants to use what you saved in your Coupe account. Sign in first, then
              choose whether to allow it.
            </p>
            <Link className="button" to="/login" state={{ from: location }}>Sign in</Link>
          </>
        ) : request.state === "asking" ? (
          <>
            <h1 id="connect-title">Let {request.agent.name} use your Coupe account?</h1>
            <p>
              {request.agent.isLocal
                ? `The app asking is at ${request.agent.address}, on the computer you're using now. Coupe can't check which app it is, so continue only if you just started this yourself, for example in Claude Code.`
                : `You'll go back to ${request.agent.address}. Continue only if you just started this there yourself.`}
            </p>
            <h2>It will be able to</h2>
            <ul>
              <li>See your bar and your shopping list</li>
              <li><strong>Add and remove ingredients in both</strong></li>
              <li>See the cocktails you tried and your favorites</li>
              <li><strong>Mark cocktails as tried or favorite, and remove those marks</strong></li>
              <li><strong>Read your ratings and the notes you wrote</strong></li>
              <li><strong>Rate cocktails and write notes, and change or remove yours</strong></li>
              <li>See your name, email address, and profile picture</li>
            </ul>
            <h2>It won't be able to</h2>
            <ul>
              <li>Change your account</li>
            </ul>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <div className="connect-actions">
              <button
                className="button"
                type="button"
                disabled={answering}
                onClick={() => void answer(true)}
              >
                Allow
              </button>
              <button
                className="button button-secondary"
                type="button"
                disabled={answering}
                onClick={() => void answer(false)}
              >
                Don't allow
              </button>
            </div>
            <p className="auth-note">
              You're signed in as {user.email}. You can undo changes and disconnect at any time,
              under Connected agents in Coupe's settings. What the agent sees is also covered by
              its own provider's privacy policy.
            </p>
          </>
        ) : request.state === "expired" ? (
          <>
            <h1 id="connect-title">This request has expired</h1>
            <p>Go back to your agent and connect Coupe again.</p>
            <Link to="/">Go to Coupe</Link>
          </>
        ) : request.state === "refused" ? (
          <>
            <h1 id="connect-title">Coupe can't connect this app</h1>
            <p>
              Only Claude, Claude Code, and ChatGPT can use a Coupe account for now. This app got no
              access. It can still find cocktails without an account.
            </p>
            <Link to="/agents">Use Coupe with an AI agent</Link>
          </>
        ) : (
          <>
            <h1 id="connect-title">Connect your agent</h1>
            <p role="status">
              {request.state === "leaving" ? "Going back to your agent…" : "Loading the request…"}
            </p>
          </>
        )}
      </section>
      <p className="login-notice phone-only"><FeedbackLink /></p>
      <FeedbackButton />
    </main>
  );
}
