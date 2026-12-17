# CarWise India V2 — Architecture

## Stack
- Frontend: React, Vite, Tailwind CSS
- Backend: Python, FastAPI
- Database: MongoDB

## Principles
- Keep the rebuild isolated on `rebuild/carwise-v2` until reviewed.
- Keep secrets in environment variables; never commit credentials.
- Validate database backups and target database before destructive data operations.
- Build API contracts and data models before wiring catalogue UI.

## Initial milestones
1. Establish frontend/backend foundations.
2. Define MongoDB collections and seed strategy.
3. Implement catalogue and search APIs.
4. Build the premium automotive user experience.
5. Add comparison, favourites, and ownership tools.
6. Test and deploy V2 before merging to `main`.
