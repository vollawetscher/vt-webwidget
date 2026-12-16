import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HelpCenter } from "./help/HelpCenter";
import { HelpWidget } from "./widget/HelpWidget";
import "./demo/demo.css";

const root = document.getElementById("root");
if (!root) throw new Error("root fehlt");

createRoot(root).render(
  <StrictMode>
    <HelpCenter />
    <HelpWidget />
  </StrictMode>,
);
