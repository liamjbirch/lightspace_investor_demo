import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import App from "./App";
import Pilot from "./pilot/Pilot";
import { HostedSession } from "./hosted-session";
import "./styles.css";
const portable = document.documentElement.dataset.portable === "true";
const Router = portable ? HashRouter : BrowserRouter;
if (portable && !window.location.hash.startsWith("#/")) {
  window.history.replaceState(null, "", "#/");
}
const baseUrl = import.meta.env.BASE_URL;
const routerProps =
  !portable && baseUrl && baseUrl !== "/"
    ? { basename: baseUrl.replace(/\/$/, "") }
    : {};
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Router {...routerProps}>
      {import.meta.env.MODE === "pilot" ? (
        <Pilot />
      ) : (
        <HostedSession>
          <App />
        </HostedSession>
      )}
    </Router>
  </React.StrictMode>,
);
