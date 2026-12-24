import { createRoot } from "react-dom/client";
import App from "./App";
import { startMeasures } from "./lib/measures";
import { startTheme } from "./lib/theme";
import "./styles.css";

startTheme();
startMeasures();
createRoot(document.getElementById("root")!).render(<App />);
