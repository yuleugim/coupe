import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { readGuestRecord, updateGuestRecord } from "../lib/guestStorage";
import { moveGuestDataToAccount } from "../lib/guestTransfer";
import { accountData } from "../lib/savedData";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isGuest: boolean;
  loading: boolean;
  error: string | null;
  transferError: string | null;
  isConfigured: boolean;
  signInWithGoogle: (returnPath: string) => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// When Google sign-in fails or is cancelled, Supabase sends the person back
// with the reason in the address.
function readSignInError(): string | null {
  for (const part of [window.location.hash, window.location.search]) {
    const params = new URLSearchParams(part.slice(1));
    if (params.has("error")) {
      return params.get("error_description") ?? "Google sign-in did not finish. Please try again.";
    }
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(readSignInError);
  const [guestActive, setGuestActive] = useState(() => readGuestRecord().active);
  const [transferError, setTransferError] = useState<string | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError(sessionError.message);
        } else {
          setSession(data.session);
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Could not restore the session.");
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      // Keep a sign-in error visible until someone is signed in.
      if (nextSession) setError(null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Pages wait for this, so they never show an account before a guest's data is in it.
  useEffect(() => {
    if (!supabase || !userId || !guestActive) return;

    let active = true;
    setTransferError(null);
    moveGuestDataToAccount(accountData(supabase), userId)
      .catch(() => {
        if (active) {
          setTransferError(
            "Could not copy everything saved in this browser to your account. Reload the page to try again.",
          );
        }
      })
      .finally(() => {
        if (active) setGuestActive(false);
      });
    return () => {
      active = false;
    };
  }, [userId, guestActive]);

  function continueAsGuest() {
    updateGuestRecord(() => ({ active: true }));
    setGuestActive(true);
  }

  async function signInWithGoogle(returnPath: string) {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${returnPath}` },
    });
    if (authError) throw authError;
  }

  async function signOut() {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { error: authError } = await supabase.auth.signOut();
    if (authError) throw authError;
  }

  const value: AuthContextValue = {
    session,
    user: session?.user ?? null,
    isGuest: guestActive && !session,
    loading: loading || (guestActive && Boolean(session)),
    error,
    transferError,
    isConfigured: isSupabaseConfigured,
    signInWithGoogle,
    signOut,
    continueAsGuest,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
