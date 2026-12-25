import { useAccountOutOfReach } from "../lib/connection";
import { isInstalled } from "../lib/installed";
import { useAuth } from "./AuthProvider";

// Whether an account can only be looked at now, in the installed app. Refusing changes
// is better than losing them later. Guests keep everything in the browser, so nothing
// changes for them.
export function useReadOnly(): boolean {
  const { user } = useAuth();
  const outOfReach = useAccountOutOfReach();
  return Boolean(user) && outOfReach && isInstalled();
}
