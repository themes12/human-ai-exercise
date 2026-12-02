import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import CrossDraw from "./CrossDraw";
import "tldraw/tldraw.css";
import "./crossdraw.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <CrossDraw />
  </StrictMode>,
);
