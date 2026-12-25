# MedixPro backend

Express + MySQL API for the frontend. All endpoints and their answers: [docs/api-contracts.md](../docs/api-contracts.md).

| Command | What it does |
|---|---|
| `npm run dev` | Development, with the database in `.env` (**the live hospital database**) |
| `npm run dev:local` | Development, with the database in `.env.local` (this PC) |
| `npm run db:setup:local` | Creates the local database, tables and demo logins. Never drops anything |
| `npm run build` / `npm start` | Production build and start, using `.env` |
| `npm test` / `npm run typecheck` | Unit tests / type check |

## Layout

| Folder | Holds |
|---|---|
| `src/routes` | Which address goes to which controller, and who may use it |
| `src/controllers` | Reads the request, returns the answer |
| `src/services` | The rules and the database queries |
| `src/models/resources.ts` | Tables that only need list / get / create / update / delete: add a new one here |
| `src/middleware` | Login and role checks, error answers |
| `database/schema.sql` | Structure of the original tables (no data) |
| `database/pending-changes.sql` | Two columns that must become longer. **Not applied** |
| `data/store` | Old JSON data, no longer used by the application. Keep it until the live server is switched over ([steps](../docs/json-to-mysql/07-json-storage-removed.md)) |

## Good to know

- Date-times are stored in UTC.
- The API never creates or changes tables when it starts.
- **Daily use:** `npm run build`, then `npm start` (main folder). Pages open at once. `npm run dev` is for programming: it builds each page on its first click, one at a time, and forgets it after a minute. Build again after a code change. On a PC, `frontend/.env.production.local` (not in git) needs `NEXT_PUBLIC_API_URL=http://localhost:5000/api`, `BACKEND_URL=http://localhost:5000`, `NEXT_DIST_DIR=.next-build`. `npm start` also uses the **live** database.
- `npm run dev` (from the main folder) uses the **live** server (`.env`, SSH tunnel on port 3307 needed): what you save is real hospital data. `npm run dev:local` uses MySQL on this PC (`.env.local`). There is no fallback: `DB_EXPECT_HOST` names the only MySQL server that is accepted, and a missing setting stops the start. Required: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT`, `JWT_SECRET`; `ORIGIN` when the website has another address.
- `/api/store` needs a login; who sees and changes what is in `src/services/storeAccess.ts`. A new department name must be added there, or it sees only the hospital structure.
- Pharmacy refill requests do not work yet: their table is not part of this phase.
- The data of the browser modules is in MySQL too. After changing those tables by hand, raise the version in `store_versions`.
- There is no automatic backup: schedule a daily `mysqldump`.
