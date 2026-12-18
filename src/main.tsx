import React from "react";
import ReactDOM from "react-dom/client";
import "./styles/index.css";
import { App } from "./app/App";
import { installDiagnostics } from "./services/diagnostics";

installDiagnostics();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);