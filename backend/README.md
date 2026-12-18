# CarWise India V2 — Backend

## Purpose

This folder contains the FastAPI service for the React frontend. It exposes
health, normalized catalogue and variant-detail endpoints backed by MongoDB
Atlas. The V2 API reads from the separate `carwise_india_v2` database.

## Libraries

- FastAPI: API routes and request validation.
- Uvicorn: local ASGI development server.
- PyMongo: synchronous MongoDB client and aggregation pipeline.
- pydantic-settings: typed environment configuration.
- pytest/httpx: backend test tooling.

## API endpoints

- `GET /api/v1/health`: service and database connectivity status.
- `GET /api/v1/cars/catalogue`: paginated variant cards with search, fuel,
  sort and limit/skip parameters.
- `GET /api/v1/cars/catalogue/{model_id}/{variant_id}`: related model,
  variant, price, specifications, features, colours and media for a detail view.
- `GET /api/v1/cars`: legacy flat-catalogue endpoint retained for compatibility.

The normalized catalogue joins `models`, `brands`, `variants`, `prices`
and `media`. The detail endpoint reads `specifications`, `features`,
`colours` and media for the selected variant. The catalogue endpoints are
read-only: they do not insert, update, delete or drop documents.

## Run on Windows (PowerShell)

From the repository root:

```powershell
cd backend
python -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open `http://127.0.0.1:8000/docs` for interactive API documentation.

## MongoDB setup

Set `MONGODB_URI` and `MONGODB_DATABASE=carwise_india_v2` in your local
`.env`. Keep `.env` private and never paste credentials into chat or commit
them. The original database is not used by the V2 catalogue routes.

## Customize

Change the allow-listed sort fields and response projection in
`app/routers/cars.py`. Add detail fields in the variant-detail endpoint and
map them in `frontend/src/lib/api.js`. Update the data contract in
`docs/DATA_MODEL.md` whenever normalized collection relationships change.


## Official showroom refresh

From the `backend` directory, validate the curated manufacturer lineup first:

```powershell
python -m scripts.refresh_showroom_catalogue --manifest data/official_showroom_catalogue.json
```

If the dry-run is valid, apply it explicitly:

```powershell
python -m scripts.refresh_showroom_catalogue --manifest data/official_showroom_catalogue.json --apply
```

The script is locked to `MONGODB_DATABASE=carwise_india_v2`. It marks models unverified by default, marks only the 78 models in the current official-lineup manifest as available, and upserts 23 official Toyota Glanza, Hyundai Creta, Kia Seltos, MG Windsor EV, Hyundai Venue, Kia Sonet, Nissan Magnite and Volvo XC60 exterior/interior images. It does not delete models or touch the original database. Models outside the manifest remain stored but are hidden until verified.
