/*
 * PURPOSE: Configure Vite's local development server and production bundler.
 * LIBRARIES: Vite provides the dev server/build pipeline; @vitejs/plugin-react
 * enables React JSX transformation and React Fast Refresh during development.
 * DATA FLOW: npm run dev/build -> Vite -> React source modules -> browser bundle.
 * CUSTOMIZE: Change server.port or add proxy rules when local API routing needs them.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
