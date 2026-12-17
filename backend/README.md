# CarWise India V2 — Backend

## Purpose
This folder contains the FastAPI service used by the React frontend. It provides health and car-catalogue endpoints and reads catalogue records from MongoDB Atlas.

## Libraries
- FastAPI: API routes and request validation.
- Uvicorn: local ASGI development server.
- PyMongo: synchronous MongoDB client.
- pydantic-settings: typed environment configuration.
- pytest/httpx: API tests.

## Data flow
React sends HTTP requests to `/api/v1`. FastAPI validates query parameters, the cars router builds a safe MongoDB filter/sort, and the database layer reads the configured `cars` collection. MongoDB `_id` values are serialized as strings. No endpoint writes or deletes data.

## Algorithms
Catalogue search uses a case-insensitive regular-expression match against make, model, and variant. Fuel filtering uses an exact normalized match. Sorting is restricted to an allow-list so user input cannot become an arbitrary database field. Results are limited to a bounded page size.

## Run on Windows (PowerShell)
From the repository root:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open `http://127.0.0.1:8000/docs` for API documentation. If MongoDB is not configured, health remains available and the cars endpoint returns HTTP 503 with a clear message.

## MongoDB setup
Set `MONGODB_URI` and `MONGODB_DATABASE` in your local `.env`. Keep `.env` private and never paste credentials into chat or commit them. The backend expects a collection named `cars`; its initial schema is described in `docs/DATA_MODEL.md`.

## Customize
Change allowed sort fields in `app/routers/cars.py`, database/collection names in `.env`, and the response model in `app/models/car.py`. Add new routes under `app/routers` and register them in `app/main.py`.
