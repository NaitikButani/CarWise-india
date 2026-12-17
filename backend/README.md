# CarWise India API — V2

Run: create a virtual environment, `pip install -r requirements.txt`, copy `.env.example` to `.env`, then `uvicorn app.main:app --reload --port 8000`.

Open http://localhost:8000/docs. Set MONGODB_URI and MONGODB_DATABASE locally. No collection is dropped or changed by starting the service. Catalogue returns HTTP 503 until a DB connection is configured.

Each Python source module explains its purpose, algorithm and important decisions in a top-of-file docstring.
