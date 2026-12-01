import { getCurrentWindow } from "@tauri-apps/api/window";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ToastProvider } from "./hooks/useToast";
import Pulse from "./Pulse";
import Reminder from "./Reminder";
import "./styles/app.css";

const label = getCurrentWindow().label;
if (label === "pulse") document.documentElement.classList.add("pulse-window");
if (label === "reminder")
  document.documentElement.classList.add("reminder-window");

function Root() {
  if (label === "pulse") return <Pulse />;
  if (label === "reminder") return <Reminder />;
  return (
    <ToastProvider>
      <App />
    </ToastProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
