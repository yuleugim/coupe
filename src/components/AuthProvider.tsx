import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isAuthRetryableFetchError, type Session, type User } from "@supabase/supabase-js";
import { replaceShownCopy } from "../lib/connection";
import { offerGuestDataToNextAccount, readGuestRecord } from "../lib/guestStorage";
import { moveGuestDataToAccount } from "../lib/guestTransfer";
import { copiedUserId, setCopyOwner } from "../lib/offlineCopy";
import { accountData } from "../lib/savedData";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

interface AuthContextValue {
  session: Session | null;
  // Only the id is known when an installed app opens without a connection.
  user: Pick<User, "id" | "email"> | null;
  // Everyone who isn't signed in uses Coupe as a guest.
  isGuest: boolean;
  loading: boolean;
  error: string | null;
  transferError: string | null;
  isConfigured: boolean;
  signInWithGoogle: (returnPath: string) => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => void;
}

// How long the installed app waits for a login to be renewed before it shows the
// offline copy. Supabase itself keeps trying for up to 30 seconds.
const renewalTime = { online: 5_000, offline: 500 };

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
  // Whose offline copy is shown, while their login can't be renewed.
  const [offlineUserId, setOfflineUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(readSignInError);
  const [transferPending, setTransferPending] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const sessionUserId = useRef<string | null>(null);
  const userId = session?.user.id;
  const isGuest = !loading && !session && !offlineUserId && !error;

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    function applySession(nextSession: Session | null) {
      const nextUserId = nextSession?.user.id ?? null;
      // The same session is reported several times, but its data moves only once.
      if (nextUserId !== sessionUserId.current) {
        sessionUserId.current = nextUserId;
        setTransferPending(nextUserId !== null && readGuestRecord().active);
      }
      setCopyOwner(nextUserId);
      setOfflineUserId(null);
      setSession(nextSession);
      if (nextSession) replaceShownCopy();
    }

    // An expired login can't be renewed offline, but that doesn't log anyone out.
    const copiedId = copiedUserId();
    function openOffline() {
      if (!active || !copiedId || sessionUserId.current) return;
      setCopyOwner(copiedId);
      setOfflineUserId(copiedId);
      setLoading(false);
    }
    const renewalTimer = copiedId
      ? window.setTimeout(openOffline, navigator.onLine ? renewalTime.online : renewalTime.offline)
      : undefined;

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        window.clearTimeout(renewalTimer);
        if (sessionError && copiedId && isAuthRetryableFetchError(sessionError)) {
          openOffline();
        } else if (sessionError) {
          setError(sessionError.message);
        } else {
          applySession(data.session);
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        window.clearTimeout(renewalTimer);
        setError(cause instanceof Error ? cause.message : "Could not restore the session.");
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Also sent when a login could not be renewed. getSession above tells those apart.
      if (!active || (event === "INITIAL_SESSION" && !nextSession)) return;
      window.clearTimeout(renewalTimer);
      applySession(nextSession);
      // Keep a sign-in error visible until someone is signed in.
      if (nextSession) setError(null);
      setLoading(false);
    });

    return () => {
      active = false;
      window.clearTimeout(renewalTimer);
      subscription.unsubscribe();
    };
  }, []);

  // Pages wait for this, so they never show an account before a guest's data is in it.
  useEffect(() => {
    if (!supabase || !userId || !transferPending) return;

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
        if (active) setTransferPending(false);
      });
    return () => {
      active = false;
    };
  }, [userId, transferPending]);

  useEffect(() => {
    if (isGuest) offerGuestDataToNextAccount();
  }, [isGuest]);

  function continueAsGuest() {
    setError(null);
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
    // Supabase has to end the login, and would only fail after trying for a while.
    if (!navigator.onLine) throw new Error("You're offline. Connect to the internet to sign out.");
    const { error: authError } = await supabase.auth.signOut();
    if (authError) throw authError;
  }

  const value: AuthContextValue = {
    session,
    user: session?.user ?? (offlineUserId ? { id: offlineUserId } : null),
    isGuest,
    loading: loading || transferPending,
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
