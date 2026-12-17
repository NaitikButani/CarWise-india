# CarWise India V2 Architecture

## Stack
React 18 + Vite + Lucide; FastAPI + Pydantic Settings + PyMongo; MongoDB Atlas.

## Request flow
1. React renders the discovery page with a small preview dataset.
2. On mount it calls GET /api/v1/cars.
3. Live API data replaces preview records when returned; otherwise preview mode remains usable.
4. Search is case-insensitive substring matching; fuel is exact category filtering; price sort is numeric.
5. FastAPI validates query values, constructs safe MongoDB filters, sorts and limits results.

## Code-comment standard
Every source file starts with purpose, libraries, algorithms/data flow, and key decisions. Inline comments explain non-obvious intent, not obvious syntax.

## Data integrity
V2 stays on rebuild/carwise-v2; main is unchanged. API never drops collections. Verify Atlas project, cluster, database, collection inventory and a restorable backup before any destructive database operation. Never commit credentials.

## Milestones
1. [x] Frontend and backend foundation.
2. [ ] Verify Atlas target and backup; define schema and seed plan.
3. [ ] Import validated Indian car catalogue.
4. [ ] Add detail, comparison, saved cars and EMI modules.
5. [ ] Test/deploy V2 and review PR before production cutover.
