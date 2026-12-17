# CarWise India V2 frontend

## Purpose and dependencies

This folder contains the React user interface for CarWise India V2. React and
ReactDOM power the interface, Lucide React supplies icons, and Vite builds and
serves the application. Source files document their purpose, libraries,
algorithms, data flow and customization points in their opening comments.

## Included experience

- Premium responsive home page and Indian car catalogue.
- Search across brand, model, variant, body style and fuel type.
- Fuel, body-style and maximum-price filters.
- Sorting by featured order, price and name, plus pagination.
- Variant detail drawer connected to technical specifications, features and
  available colours from the normalized V2 API.
- Save/favourite cars with browser-local persistence.
- Side-by-side comparison for up to three catalogue entries.
- Interactive EMI calculator with adjustable down payment, interest rate and loan tenure.
- Graceful preview catalogue fallback when the API is unavailable.

## Install and run

From this folder:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://127.0.0.1:5173).

Production build:

```powershell
npm run build
```

## API connection

By default, `src/lib/api.js` requests FastAPI at
`http://127.0.0.1:8000`. If the backend runs elsewhere, create
`.env.local` in this folder and set:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Do not put MongoDB credentials or other secrets in frontend environment files.
Vite variables are exposed to the browser.

## Data accuracy

Live catalogue data comes from the normalized `carwise_india_v2` database.
Imported prices and specifications may be outdated or incomplete. The website
labels prices as catalogue values and asks visitors to verify current offers
with the manufacturer or dealer. Preview data is illustrative only.
