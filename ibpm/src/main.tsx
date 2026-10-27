import { Buffer } from "buffer";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// web3.js and Anchor expect a global Buffer in the browser.
globalThis.Buffer ??= Buffer;

createRoot(document.getElementById("root")!).render(<App />);
