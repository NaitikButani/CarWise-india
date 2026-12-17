// PURPOSE: Configures Vite's React plugin and local development server.
// ALGORITHM: Vite serves ES modules in development and bundles the dependency graph for production.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({ plugins: [react()], server: { host: "0.0.0.0", port: 5173 } });