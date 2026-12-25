import { createRoot } from "react-dom/client";
import App from "./App";
import { watchConnection } from "./lib/connection";
import { startInstall } from "./lib/install";
import { startMeasures } from "./lib/measures";
import { reportErrors } from "./lib/reportErrors";
import { startTheme } from "./lib/theme";
import { reloadWhenPartIsGone } from "./lib/updates";
import { countVisits } from "./lib/visits";

// First, so it also hears what goes wrong below. Not in development, where the console shows it.
if (import.meta.env.PROD) reportErrors();
startTheme();
startMeasures();
startInstall();
watchConnection();
reloadWhenPartIsGone();
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD) countVisits();
