# Code quality audit

24 December 2026. Phase 1 is done and tested; phases 2 to 6 are proposals. Numbers come from an import graph of every source file, not from estimates.

## 1. Where the complexity is

| | Backend | Frontend, before | Frontend, after phase 1 |
|---|---:|---:|---:|
| Source files | 62 | 876 | 860 |
| Lines of TypeScript | 4,123 | 127,261 | 117,116 |
| Files nothing uses | 0 | 14 | 0 |
| Exports nothing uses | 0 | 59 | 0 |
| `any` | 106 | 1,300 | 1,241 |
| Lines longer than 240 characters | 0 | 3,624 | 3,363 |

The backend is small and already in the requested structure. The complexity is in the frontend, for five reasons:

1. **Many screens show made-up data.** 303 page files contain invented rows, and 337 more screens come from the configuration in `features/table-pages`. Nothing entered there is saved.
2. **Two patient systems.** 20 files use the old tables (`patients`, `appointments`, `invoices`, through `/api/patients` and so on). 20 others use the new ones (`hms_patients`, ..., through `/api/store`). A patient registered in one does not appear in the other.
3. **Very dense files.** For example `EquipmentPages.tsx`: 480 lines, 81 KB.
4. **Small helpers written again and again**: the date of today, money format, CSV download, Modal, Badge, Field, Btn.
5. **Menus with dead entries.** 167 links open "not found", 99 of them in the CRM menu.

## 2. Problems that affect users

| Problem | Where | Effect |
|---|---|---|
| "Today" is calculated in UTC | 25 places, among them `data/finance/store.ts`, `data/finance/engine.ts`, `data/actions.ts` | Between 00:00 and 05:30 in India the date is **yesterday**. Bills and payments made then can get the wrong date |
| Dead menu links | CRM 99, IT 18, facilities 11, executive 10, records 9, default 8, inventory 7, laboratory 4, OT 1 | "Page not found" |
| Screens with invented numbers look real | Administrator, IT, facilities, records, executive and super admin menus | Someone may take a decision on them |
| Two patient systems | see above | Records split over two places |

## 3. Structure

Current and proposed are the same at the top level; no new layers are needed.

```
backend/src
  config/       settings, database connection
  routes/       addresses and who may call them
  controllers/  request in, answer out
  services/     rules and queries of one subject
  models/       table definitions, document <-> table mapping
  middleware/   login, errors
  utils/        dates, fields, paging, http
frontend/src
  app/          one folder per address, thin pages
  features/     screens per department
  components/   shared parts (layout, dialogs, tables)
  data/         shared data and business rules
  lib/          API client, login state
  config/       menus
```

Two requested changes are not recommended:
- **Moving the SQL from services to models.** Most services are under 200 lines and each query is used once. It would double the number of files without making anything simpler.
- **A separate `types` folder.** Each type is used next to where it is defined; the few shared ones are in `utils/http.ts`.

## 4. File classification

**KEEP**: all of `backend/src`; `frontend/src/data` (business rules), `lib`, `config`, `components/Layout`, `features/*` with real data; `backend/scripts` and `backend/data` until live is switched over.

**REFACTOR**

| File | Why |
|---|---|
| `appointments/consultation/[id]/page.tsx` (1,340 lines), `room-allotment/requests/page.tsx` (1,290), `room-allotment/new/page.tsx` (1,174), `room-allotment/by-department/page.tsx` (883), `admissions/ipd/add/page.tsx` (729) | Data, form and layout in one component |
| `features/diagnostics/EquipmentPages.tsx`, `SamplePages.tsx`, `features/inventory/ProcurementPages.tsx`, `features/finance/AccountsPages.tsx` | Several screens per file, very long lines |
| `config/navigation/*.ts` | Dead links |
| 16 files that call `axios` or `fetch` themselves | Repeat what `lib/api.ts` does (token, time limit, errors) |

**MERGE**

| Files | Into |
|---|---|
| `records/birth` and `records/death`: list, add, edit (6 pages, 65 to 85 identical blocks per pair) | One list and one form with a type |
| `reviews/doctors`, `reviews/patients` | One page with a type |
| `admin/communication/*` (5), `admin/patients/*` (5) | One screen each, if they stay |
| `today`, `money`, `downloadCsv`, `Modal`, `Badge` copies | One shared function or component each |
| `README.md`, `QUICK_START.md`, `SETUP_GUIDE.md` (still describe Prisma) | One `README.md` |
| 4 system tour guides | One |

**REMOVE, done in phase 1**: see section 6.

**REMOVE, needs a decision**: 171 page files without data that no menu or screen links to, nearly all under `/superadmin` (they still open when the address is typed); `frontend/C/*.png` (not used by the code, possibly design sources).

## 5. API and database

- 180 endpoints. Every endpoint the frontend calls exists. `GET/PUT/DELETE /suppliers/:id` are not called by the frontend; they stay, because the API must not change.
- The application keeps no business data in JSON files: everything goes through MySQL. There is no fallback between databases.
- No repeated database queries of note are left: the shared data is read once per version, one request per module.

## 6. Phase 1: unused code (done)

About 16,000 lines and 8 packages removed. No screen, address, API call or calculation was changed.

| Removed | Proof |
|---|---|
| 13 components and tests that were never imported, plus `features/hospital/config.tsx` | No path from any page leads to them |
| `Sidebar.legacy.tsx.bak` (4,432 lines), `frontend/page.tsx`, `test-login.html`, empty `hr-seed.js`, 3 guides of a removed tour | Named nowhere; `test-login.html` contained an administrator password |
| 299 table screens in `features/table-pages/registry` (4,010 lines) | 263 were missing from the list of served addresses, 36 were hidden by a page of their own |
| 71 functions in `lib/api.ts` | Called nowhere. The endpoints themselves still exist |
| The main components of `InvestigationDesk.tsx` and `ConsultationWorkspace.tsx` | Only smaller parts of these files are used by screens |
| Unused exports and what only they used | Repeated until none was left |
| `@tanstack/react-query`, `class-variance-authority`, `clsx`, `date-fns`, `html2canvas`, `react-big-calendar`, `shepherd.js`, `styled-components` | Not imported |

Added: `dayjs`. Seven pages use it, but it was only installed because `react-big-calendar` needed it. No package changed version.

The detailed laboratory result form (enter values, verify, sign) was part of the unused `InvestigationDesk`. The screens in use upload the report as a file. If the detailed form is wanted, restore it from git.

### Tests

| Test | Result |
|---|---|
| Clean install and production build | Passed, 618 pages |
| Every fixed page address opened on that build | 952 of 952 |
| Sign-in of every account, access per role | 52 of 52, 906 of 906 checks |
| Patient, appointment, consultation, prescription, laboratory, radiology, pharmacy, billing, refund, expense, IPD, OT, inventory, leave, payslip, staff login | 18 of 18 |
| Six departments, rows checked in MySQL | 6 of 6 |
| Seven roles in a browser: sign in, open pages, sign out | Passed |

All on a temporary copy of the database. The live database was not used for tests.

## 7. Plan

Each phase is tested as above before the next one starts.

| Phase | What | Benefit | Risk |
|---|---|---|---|
| 1 | Unused code and packages | 16,000 lines less | Very low. **Done** |
| 2 | One "today" in local time | Right dates at night | Low, but it changes a date rule: **needs approval** |
| 3 | One API client; shared money, CSV and dialog helpers | Same errors everywhere, fewer copies | Low |
| 4 | Merge birth/death and review pages | About 6 pages become 3 | Low |
| 5 | Dead menu links and demo screens | The largest simplification: up to 640 screens | Low technically; **needs a decision** |
| 6 | Split the five largest pages | Easier to change | Medium: one page at a time |
| Later | One patient system | Ends the split of records | High: moves data, a project of its own |

Not planned: replacing 1,241 `any` in one go. They are fixed in files that are being changed anyway.
