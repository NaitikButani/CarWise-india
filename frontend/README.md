# CarWise India frontend

## Purpose and dependencies

This folder contains the React user interface for CarWise India V2. The package
manifest defines React and ReactDOM for the interface, Lucide React for icons,
and Vite plus its React plugin for development and production builds.

The manifest is JSON, which does not support comments. This README documents
its purpose and the frontend dependency choices. Source files include their own
purpose, library, algorithm/data-flow, and customization notes at the top.

## Install and run

From this folder:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://127.0.0.1:5173).

Build check:

```powershell
npm run build
```

## API connection

By default, `src/lib/api.js` requests the FastAPI server at
`http://127.0.0.1:8000`. If your backend runs elsewhere, create
`.env.local` in this folder and set:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Do not put MongoDB credentials or other secrets in frontend environment files.
Vite variables are exposed to the browser.

## Current catalogue note

The page starts with a small illustrative preview catalogue. Live data is
loaded from the API when available. The backend route is being aligned with
the normalized V2 collections; do not treat preview prices as current offers.
