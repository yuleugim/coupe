import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { LicenseNotice } from "../components/LicenseNotice";

interface LoginLocationState {
  from?: { pathname?: string };
}

export function LoginPage() {
  const { user, loading, error: authError, isConfigured, signIn, signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const from = (location.state as LoginLocationState | null)?.from?.pathname ?? "/suggestions";

  if (loading) {
    return <main className="app-main"><p>Loading your session…</p></main>;
  }

  if (user) return <Navigate to={from} replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!isConfigured) {
      setError("Add the Supabase URL and anon key to .env.local before signing in.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        await signUp(email, password);
        setMessage("Account created. If email confirmation is enabled, check your inbox. You can then log in.");
      } else {
        await signIn(email, password);
        navigate(from, { replace: true });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="app-main login-page">
      <section className="card auth-card" aria-labelledby="auth-title">
        <p className="eyebrow">Coupe</p>
        <h1 id="auth-title">{mode === "signin" ? "Log in" : "Create an account"}</h1>
        <p>Save your ingredients and find cocktails you can make.</p>

        {!isConfigured && (
          <div className="message message-warning" role="status">
            <strong>Supabase setup required.</strong>
            <p>Copy <code>.env.example</code> to <code>.env.local</code> and add your public project URL and anon key.</p>
          </div>
        )}
        {(error || authError) && (
          <p className="message message-error" role="alert">{error ?? authError}</p>
        )}
        {message && <p className="message message-success" role="status">{message}</p>}

        <form onSubmit={handleSubmit} className="form-stack">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={!isConfigured || submitting}
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={6}
            disabled={!isConfigured || submitting}
          />
          <button className="button" type="submit" disabled={!isConfigured || submitting}>
            {submitting ? "Please wait…" : mode === "signin" ? "Log in" : "Sign up"}
          </button>
        </form>

        <button
          className="button button-link"
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setMessage(null);
          }}
        >
          {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Log in"}
        </button>
      </section>
      <footer className="login-notice">
        <LicenseNotice />
        <p><Link to="/privacy">Privacy policy</Link></p>
      </footer>
    </main>
  );
}
