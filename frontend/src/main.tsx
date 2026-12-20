import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./crm-theme.css";
import "./crm-workspace.css";
import "./crm-motion.css";
import "leaflet/dist/leaflet.css";
import { installUiEnhancer } from "./utils/uiEnhancer";

installUiEnhancer();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
