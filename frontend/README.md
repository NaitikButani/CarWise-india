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
- Full-screen vehicle profile with variant selector, official-media gallery, technical specifications, variant features and colours.
- Save/favourite cars with browser-local persistence.
- Full-screen comparison for up to three cars, with best-in-category highlights and feature-by-feature differences.
- Interactive EMI calculator with adjustable down payment, interest rate and loan tenure.
- No legacy/sample fallback: a failed V2 API connection shows an error instead of displaying stale sample cars.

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

Catalogue reads are locked to the `carwise_india_v2` database. The API excludes records whose imported status is `upcoming`. That legacy `on_sale` flag is not yet proof of current showroom availability, so the official manufacturer lineup must still be checked model by model before calling the roster current. Customer-facing car photos are restricted to media explicitly marked `manufacturer`, `official` or `manufacturer_website`; older Wikimedia/reference photos are not used. Missing official exterior/interior photos display a placeholder rather than a misleading image. Prices and specifications must be checked against current manufacturer pages.
