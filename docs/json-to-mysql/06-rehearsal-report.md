# 6. Backup and rehearsal report

24 December 2026. The migration was rehearsed on a restored copy of the live database. **The live import followed the same day; see the next section.**

## Live import: PASS (58 of 58)

- 215 new tables and 4,400 rows were created in `medixpro` on `srv910010`. The checks and values are the same as in the rehearsal table below.
- A separate comparison over a new connection found the imported tables identical to the rehearsal, and all 46 old tables unchanged.
- Backup taken just before: `C:\\Users\\DELL\\medixpro-backups\\medixpro-live-20261224-before-import.sql` (SHA-256 `1d9cf1b34e66515adca9ac55c9e26733653e052d3b6579f30d75b1438e63c8f0`).
- The 46 old tables have **not** been removed. Removal and putting them back from the backup were rehearsed locally without damage to the new tables. The application still uses them, including `users` for login.

## Backup: PASS

| Check | Result |
|---|---|
| Source | `medixpro` on `srv910010` |
| File | `C:\Users\DELL\medixpro-backups\medixpro-live-20261224.sql` (358,472 bytes), outside git |
| SHA-256 | `01409e3c8ee92563c67fd8453abb8433a305f348c4d4ab50d9cfa6ae07fad36f` |
| Restore into an empty local database | No errors |
| Tables, live and restored | 46 and 46 |
| Rows, live and restored | 1,226 and 1,226; every table has identical content |

The restored table definitions spell out the character set that live leaves implied, so their text is not identical for 23 tables. With that wording removed, all 46 definitions match.

## Rehearsal: 58 passed, 0 failed

- 215 new tables were created: 21 with the `hms_` prefix, 194 with names that were free.
- 4,400 rows were inserted, including 49 placeholders. 182 tables received rows; the others have no data yet.
- A second run inserted nothing and passed the same checks.
- All 46 existing tables kept the same rows and definitions.

| Area | Check | Expected | Found | Result |
|---|---|---|---|---|
| Placeholders | Missing parents are exactly the approved list | 49 | 49 | PASS |
| Fields | Records with a field that is not in the mapping | 0 | 0 | PASS |
| Schema | New tables with the mapped columns | 215 | 215 | PASS |
| Counts | Tables whose row count differs | 0 | 0 | PASS |
| Counts | Rows in MySQL | 4400 | 4400 | PASS |
| Counts | Rows whose content differs | 0 | 0 | PASS |
| Placeholders | Placeholder rows | 49 | 49 | PASS |
| Links | Broken foreign keys (5923 links checked) | 0 | 0 | PASS |
| Links | Links between modules without a parent (273 checked; known, documented) | 43 | 43 | PASS |
| Schema | Foreign keys in place | 326 | 326 | PASS |
| Fields | hospital-admin: every field equals the JSON | 0 | 0 | PASS |
| Fields | hr: every field equals the JSON | 0 | 0 | PASS |
| Fields | inventory: every field equals the JSON | 0 | 0 | PASS |
| Fields | finance: every field equals the JSON | 0 | 0 | PASS |
| Fields | pharmacy: every field equals the JSON | 0 | 0 | PASS |
| Hospital | Patients | 14 | 14 | PASS |
| Hospital | Admissions | 10 | 10 | PASS |
| HR | Employees | 34 | 34 | PASS |
| Stock | Batch quantity = ledger in - out | 9938 | 9938 | PASS |
| Stock | Batches that differ from their ledger | 0 | 0 | PASS |
| Stock | GRN lines that do not add up | 0 | 0 | PASS |
| Stock | Purchase orders that do not add up | 0 | 0 | PASS |
| Stock | Ledger value | 1084648.03 | 1084648.03 | PASS |
| Stock | Medicine stock (hospital list) | 1422 | 1422 | PASS |
| Billing | Bills, net total | 125941 | 125941 | PASS |
| Billing | Bills, paid total | 93916 | 93916 | PASS |
| Billing | Bills, balance total | 31625 | 31625 | PASS |
| Billing | Bills whose lines differ from net | 0 | 0 | PASS |
| Billing | Bills whose balance is wrong (not cancelled) | 0 | 0 | PASS |
| Billing | Pharmacy bills, net total | 39206 | 39206 | PASS |
| Billing | Pharmacy bills whose balance is wrong | 0 | 0 | PASS |
| Payments | Payments, net total | 61916 | 61916 | PASS |
| Payments | Pharmacy receipts total | 38957 | 38957 | PASS |
| Payments | Bills whose payments differ from paid | 0 | 0 | PASS |
| Payments | Receipts missing from the payments list | 0 | 0 | PASS |
| Payments | Bank money in | 104916 | 104916 | PASS |
| Payments | Bank money out | 43500 | 43500 | PASS |
| Payments | Advances whose balance is wrong | 0 | 0 | PASS |
| Journals | Total debit = total credit | 359597 | 359597 | PASS |
| Journals | Journals whose lines do not balance | 0 | 0 | PASS |
| Payroll | One attendance record per employee and day | 1177 | 1177 | PASS |
| Payroll | 2026-11: gross of the lines = run total | 1463433 | 1463433 | PASS |
| Payroll | 2026-11: net of the lines = run total | 1137452 | 1137452 | PASS |
| Payroll | 2026-11: PF of the lines = run total | 98220 | 98220 | PASS |
| Payroll | 2026-11: TDS of the lines = run total | 223080 | 223080 | PASS |
| Source data | HR employees whose staff record does not point back (already so in the JSON, kept) | 5 | 5 | PASS |
| Source data | Open admissions whose bed is not Occupied (already so in the JSON, kept) | 4 | 4 | PASS |
| Source data | Occupied beds without an open admission (already so in the JSON, kept) | 1 | 1 | PASS |
| Stock | SQL: quantity in batches | 9938 | 9938 | PASS |
| Billing | SQL: bills net | 125941 | 125941 | PASS |
| Billing | SQL: bill lines | 125941 | 125941 | PASS |
| Billing | SQL: pharmacy bills net | 39206 | 39206 | PASS |
| Payments | SQL: payments | 61916 | 61916 | PASS |
| Journals | SQL: journal line debit | 359597 | 359597 | PASS |
| Journals | SQL: journal line credit | 359597 | 359597 | PASS |
| Payroll | SQL: net pay | 1137452 | 1137452 | PASS |
| Untouched | Existing tables whose columns changed | 0 | 0 | PASS |
| Untouched | Existing tables (46) have the same content | same | same | PASS |

"Every field equals the JSON" treats a missing field, null, empty text and an empty list as the same, and 5 and "5" as the same in number columns.

The 43 links between modules without a parent are known. The mapping counted 58; 15 of them now point to a placeholder.

## Fault tests: PASS

| Fault | What the script did |
|---|---|
| A parent record is missing from the JSON | Stopped: not the approved list of 49 |
| A bill total is altered | Two billing checks failed |
| A date is invalid | Stopped and named the record and field |
| Connected to the wrong server | Stopped before any change |
| A migrated row was edited in MySQL | Stopped; the edit was kept |
| A stray row and missing rows in MySQL | Checks failed; all inserts were rolled back |

## Placeholders

Each has `isPlaceholder = 1` and a `legacyNote` starting with "MISSING - LEGACY". They contain no invented details. Reports on these tables must filter on `isPlaceholder = 0`.

## Differences from the approved mapping

- The 21 reused tables became new `hms_` tables, as approved in Option A.
- Long text columns in `hms_patients` and `diagnostic_orders` use TEXT, because MySQL limits the size of a row.
- Placeholder tables also have `legacyNote`.

## Steps used for the live server

1. Pause data entry, or stop the application, so the JSON does not change.
2. Take a new backup and compare it with this one.
3. Run the dry run, then this command from `backend`:

```
node scripts/migrate-json-to-mysql.js --apply --env .env --database medixpro --expect-host srv910010 --report <folder outside git>
```

4. Compare all 46 existing tables with the backup, and review the PASS/FAIL report.

Rows are committed only if every check passes. If one fails, no rows are kept, but the new empty tables remain, because MySQL cannot undo table creation. Existing tables are not affected either way.

**After the import, never run `prisma db push` or `prisma migrate reset` against live.** The new tables are not in `schema.prisma`, so Prisma could drop them.
