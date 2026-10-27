import { Buffer } from "buffer";

// web3.js and Anchor expect a global Buffer in the browser. Imported first in main.tsx.
globalThis.Buffer ??= Buffer;
