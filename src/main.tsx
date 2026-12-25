import { createRoot } from "react-dom/client";
import App from "./App";
import { watchConnection } from "./lib/connection";
import { startInstall } from "./lib/install";
import { startMeasures } from "./lib/measures";
import { startTheme } from "./lib/theme";
import { reloadWhenPartIsGone } from "./lib/updates";

startTheme();
startMeasures();
startInstall();
watchConnection();
reloadWhenPartIsGone();
createRoot(document.getElementById("root")!).render(<App />);
