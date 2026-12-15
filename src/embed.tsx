import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HelpWidget } from "./widget/HelpWidget";

const root = document.getElementById("root");
if (!root) throw new Error("root fehlt");

createRoot(root).render(
  <StrictMode>
    <HelpWidget embed />
  </StrictMode>,
);
