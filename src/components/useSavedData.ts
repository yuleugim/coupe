import { useMemo } from "react";
import { accountData, guestData, type SavedData } from "../lib/savedData";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthProvider";

// An account always comes before data kept in this browser.
export function useSavedData(): SavedData | null {
  const { user, isGuest } = useAuth();
  const userId = user?.id;
  return useMemo(() => {
    if (supabase && userId) return accountData(supabase);
    return isGuest ? guestData : null;
  }, [userId, isGuest]);
}
