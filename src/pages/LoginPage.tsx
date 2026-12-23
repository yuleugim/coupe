import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { LicenseNotice } from "../components/LicenseNotice";

interface LoginLocationState {
  from?: { pathname?: string };
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function LoginPage() {
  const { user, loading, error: authError, isConfigured, signIn, signInWithGoogle } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as LoginLocationState | null)?.from?.pathname ?? "/suggestions";

  if (loading) {
    return <main className="app-main"><p>Loading your session…</p></main>;
  }

  if (user) return <Navigate to={from} replace />;

  async function handleGoogle() {
    setError(null);
    setSubmitting(true);
    try {
      // The browser leaves for Google here, so the buttons stay disabled.
      await signInWithGoogle(from);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authentication failed.");
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate(from, { replace: true });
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
        <h1 id="auth-title">Log in</h1>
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

        <button
          className="button button-secondary google-button"
          type="button"
          onClick={handleGoogle}
          disabled={!isConfigured || submitting}
        >
          <GoogleLogo />
          Continue with Google
        </button>
        <p className="auth-note">New to Coupe? This creates your account.</p>

        <p className="auth-divider">Or log in with email</p>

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
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={6}
            disabled={!isConfigured || submitting}
          />
          <button className="button" type="submit" disabled={!isConfigured || submitting}>
            {submitting ? "Please wait…" : "Log in"}
          </button>
        </form>
      </section>
      <footer className="login-notice">
        <LicenseNotice />
        <p><Link to="/privacy">Privacy policy</Link></p>
      </footer>
    </main>
  );
}
