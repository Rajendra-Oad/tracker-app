import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { BrandPreview } from "./components/brand/PrezivBrandReveal";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import "./index.css";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        {location.search === "?preview=brand" ? <BrandPreview /> : <App />}
      </ErrorBoundary>
    </React.StrictMode>,
  );
}
