/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __BUILD__: string;
declare const __VERSION__: string;
declare module '*.svg?raw' { const s: string; export default s; }
declare module 'mtrl/themes/*';
