import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DemoPage } from "./demo/DemoPage";
import { HelpWidget } from "./widget/HelpWidget";
import "./demo/demo.css";

const root = document.getElementById("root");
if (!root) throw new Error("root fehlt");

createRoot(root).render(
  <StrictMode>
    <DemoPage />
    <HelpWidget />
  </StrictMode>,
);
