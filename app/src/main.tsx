import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { registerServiceWorker } from "./lib/push.ts";
import { applyLook, readCachedLook } from "./themes/look.ts";
import "./styles.css";

// Every theme's CSS, after the base styles. A new src/themes/<id>.css loads
// without an edit here. A font only downloads when text on screen uses it.
import.meta.glob("./themes/*.css", { eager: true });

// index.html already set the cached theme. This also sets it on a first visit,
// when there is no cache, before React draws anything.
applyLook(readCachedLook());
registerServiceWorker();

const root = document.getElementById("root");
if (!root) throw new Error("No #root element");

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
