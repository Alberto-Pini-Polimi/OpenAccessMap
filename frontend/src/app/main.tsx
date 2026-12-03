import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/frame.css";
import "../styles/ui.css";
import "../styles/overlays.css";
import "../styles/landing.css";
import "../styles/sections.css";
import "../styles/app.css";
import "../styles/result.css";
import "../styles/mobile.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
