# JSON to MySQL migration: mapping document (Step 1)

> **Changed on 24 December 2026 (Option A).** The live `medixpro` database on `srv910010` is not the local database this document was compared with: 18 of the 21 tables marked for reuse already hold live records. No existing table is reused or changed. Those 21 tables are created new with the `hms_` prefix: `hms_hospital_profile`, `hms_branches`, `hms_departments`, `hms_buildings`, `hms_floors`, `hms_wards`, `hms_rooms`, `hms_beds`, `hms_staff`, `hms_services`, `hms_patients`, `hms_appointments`, `hms_patient_documents`, `hms_patient_transfers`, `hms_prescriptions`, `hms_medicines`, `hms_medicine_stock_transactions`, `hms_inventory_items`, `hms_suppliers`, `hms_invoices`, `hms_insurance_claims`. The `MAIN` branch and `MB` building keep their IDs. Wherever this folder names one of the 21 tables, read it with the prefix. Results: [06-rehearsal-report.md](06-rehearsal-report.md).

Status: **draft for approval.** Prepared 24 December 2026 from `backend/data` and the local MySQL database. No table, record, JSON file or application code was changed.

| Document | Contents |
|---|---|
| [01-field-mapping.md](01-field-mapping.md) | Every JSON list, field, nested object and array, with its table, column, type and keys |
| [02-er-diagram.md](02-er-diagram.md) | Proposed ER diagrams |
| [03-table-comparison.md](03-table-comparison.md) | Existing tables compared with proposed tables |
| [04-data-conflicts.md](04-data-conflicts.md) | Differences between `store` and `live-copy` |
| [05-missing-relationships.md](05-missing-relationships.md) | Broken links, missing parents and how to keep the records |
| [06-rehearsal-report.md](06-rehearsal-report.md) | Backup check, rehearsal results and the plan for the live server |

## Summary

- **All 2,854 JSON paths** in the two datasets are mapped. Another 367 paths that the application can write, but that have no data yet, are mapped too.
- **215 tables are proposed:** 21 existing tables are reused with changes and 194 are new. The number is high because the JSON has 127 lists, and each nested list becomes a table of its own.
- **`store` is used as the proposed primary dataset. It is not confirmed as production data.**
- **`live-copy` must not be merged with it.** The same IDs and numbers are used for different records.
- **149 links are broken,** pointing to 72 missing parent records. Every record can still be kept, using 49 placeholder rows.
- **Totals agree in the store.** Stock, bills, payments, journals and payroll all match. Three hospital and HR checks fail because of problems already in the data.

## Decisions needed

| # | Decision | Recommendation |
|---|---|---|
| 1 | Which dataset is the real hospital data? | Someone who knows the hospital's records must confirm. The mapping works for either dataset, but the import cannot start without this. |
| 2 | What happens to the dataset that is not chosen? | Keep it as an untouched file. Do not merge. |
| 3 | May placeholder rows be added for missing parents? | Yes: 49 rows holding only the ID, hidden from the screens. |
| 4 | Should links between modules be enforced by MySQL? | No. Each module saves separately, so a bill can arrive before its patient, and MySQL would reject it. Index and check them instead. |
| 5 | How should the default `MAIN` branch and `MB` building in MySQL be handled? | Change their IDs to the JSON IDs. Without this the import fails on the unique code. |
| 6 | May existing tables be changed? | Yes. Apart from those two rows the reused tables are empty. |
| 7 | May HR statutory settings stay as JSON? | Yes, one row per section in `hr_settings`. They are configuration with a different shape per state and tax regime. |
| 8 | Will the old MySQL pages be moved to the new tables? | Yes, in Step 7. Until then the old pages for patients, appointments, prescriptions, rooms, services, staff, medicines, inventory, invoices and claims may stop working or show the wrong data. |

## Design rules

- **IDs, numbers and timestamps are kept exactly.** Times stay in UTC.
- **Lists inside a record** become child tables, ordered by `seq`. History and log lists share one table, `record_logs`.
- **Files stored as text inside the JSON** move to `stored_files`. Identical files are stored once (15 distinct).
- **Money** is DECIMAL(14,2). Quantities, rates and percentages are DECIMAL(14,4). Temperature is DOUBLE, because some converted values have 14 decimals.
- **Doctor and nurse passwords** move to `staff_logins`, which the API never sends to the browser.
- **Names in fields such as `by` and `createdBy`** are text in the JSON, not IDs. They stay text; matching them to users would be guesswork.
- **`extra`** is a safety net. The report lists anything that lands in it.

## Reconciliation report for `store`

These figures are the baseline. After the import, MySQL must give the same results, including the three failures.

| Module | Check | Expected | Found | Result |
|---|---|---|---|---|
| Inventory | Batch quantity total = ledger in − out | 9938 | 9938 | PASS |
| Inventory | Batches that differ from their ledger | 0 | 0 | PASS |
| Inventory | Batches below zero | 0 | 0 | PASS |
| Inventory | GRN lines: accepted + rejected + quarantine = received | 0 | 0 | PASS |
| Inventory | PO totals: taxable + tax + freight = total | 0 | 0 | PASS |
| Finance | Bills: line amounts = net | 0 | 0 | PASS |
| Finance | Bills: embedded payments = paid | 0 | 0 | PASS |
| Finance | Bills: net − paid = balance (cancelled bills excluded) | 0 | 0 | PASS |
| Finance | Bill receipts missing from the payments list | 0 | 0 | PASS |
| Finance | Journals: debit = credit | 359597 | 359597 | PASS |
| Finance | Unbalanced journals | 0 | 0 | PASS |
| Finance | Advances: amount − used − refunded = balance | 0 | 0 | PASS |
| Pharmacy | Bills: line amounts − discount = net | 0 | 0 | PASS |
| Pharmacy | Bills: embedded payments = paid | 0 | 0 | PASS |
| Pharmacy | Bills: net − paid = balance | 0 | 0 | PASS |
| Pharmacy | Bills without their dispense | 0 | 0 | PASS |
| Pharmacy | Medicine stock = sellable batches in the pharmacy store | 0 | 0 | PASS |
| HR | Attendance: one row per employee per day | 1177 | 1177 | PASS |
| HR | Payroll 2026-11: line gross = run total | 1463433 | 1463433 | PASS |
| HR | Payroll 2026-11: line net = run total | 1137452 | 1137452 | PASS |
| HR | Payroll 2026-11: earnings rows = gross | 0 | 0 | PASS |
| HR | Employee ↔ staff links that do not match both ways | 0 | 5 | FAIL |
| Hospital | Open admissions whose bed is not Occupied | 0 | 4 | FAIL |
| Hospital | Occupied beds without an open admission | 0 | 1 | FAIL |
| Hospital | Beds with two open admissions | 0 | 0 | PASS |
| System | Number counters behind the highest number used | 0 | 0 | PASS |

What the failures mean:

- **5 HR employees** point to a staff record that does not point back.
- **4 open admissions** are in beds that are no longer in the store.
- **1 bed** is marked Occupied without an open admission.

The migration keeps these as they are. Correcting them is a hospital decision.

### Record counts

"Rows now" is the current MySQL row count. Nothing has been imported.

| Module | List | JSON records | MySQL table | Rows now |
|---|---|---|---|---|
| hospital-admin | hospitalProfile | 1 | hospital_profile | 0 |
| hospital-admin | branches | 1 | branches | 1 |
| hospital-admin | departments | 16 | departments | 0 |
| hospital-admin | costCentres | 4 | cost_centres | new |
| hospital-admin | buildings | 2 | buildings | 1 |
| hospital-admin | floors | 4 | floors | 0 |
| hospital-admin | wards | 6 | wards | 0 |
| hospital-admin | rooms | 8 | rooms | 0 |
| hospital-admin | beds | 19 | beds | 0 |
| hospital-admin | staff | 33 | staff | 0 |
| hospital-admin | services | 51 | services | 0 |
| hospital-admin | tariffs | 13 | service_tariffs | new |
| hospital-admin | policies | 4 | policies | new |
| hospital-admin | approvalRules | 4 | approval_rules | new |
| hospital-admin | approvalRequests | 4 | approval_requests | new |
| hospital-admin | receptionSettings | 1 | reception_settings | new |
| hospital-admin | patients | 14 | patients | 0 |
| hospital-admin | enquiries | 4 | enquiries | new |
| hospital-admin | doctorSchedules | 4 | doctor_schedules | new |
| hospital-admin | doctorLeaves | 1 | doctor_leaves | new |
| hospital-admin | appointments | 26 | appointments | 0 |
| hospital-admin | admissions | 10 | admissions | new |
| hospital-admin | patientDocuments | 16 | patient_documents | 0 |
| hospital-admin | transfers | 6 | patient_transfers | 0 |
| hospital-admin | dischargeRegs | 1 | discharge_records | new |
| hospital-admin | feedback | 2 | patient_feedback | new |
| hospital-admin | prescriptions | 14 | prescriptions | 0 |
| hospital-admin | diagnosticOrders | 12 | diagnostic_orders | new |
| hospital-admin | encounters | 21 | encounters | new |
| hospital-admin | vitals | 8 | vitals | new |
| hospital-admin | pharmacyOrders | 12 | pharmacy_orders | new |
| hospital-admin | medicineStock | 5 | medicines | 0 |
| hospital-admin | stockLedger | 9 | medicine_stock_transactions | 0 |
| hospital-admin | samples | 4 | lab_samples | new |
| hospital-admin | homeCollections | 1 | lab_home_collections | new |
| hospital-admin | radRooms | 4 | rad_rooms | new |
| hospital-admin | radProtocols | 8 | rad_protocols | new |
| hospital-admin | reportSignatures | 1 | report_signatures | new |
| hospital-admin | reportDownloads | 0 | report_downloads | new |
| hospital-admin | equipment | 4 | equipment | new |
| hospital-admin | eqPlans | 4 | equipment_plans | new |
| hospital-admin | eqWorkOrders | 4 | equipment_work_orders | new |
| hospital-admin | eqContracts | 4 | equipment_contracts | new |
| hospital-admin | eqCalibrations | 4 | equipment_calibrations | new |
| hospital-admin | eqDowntimes | 0 | equipment_downtimes | new |
| hospital-admin | ipdEvents | 41 | ipd_events | new |
| hospital-admin | ipdAdmissionRequests | 3 | ipd_admission_requests | new |
| hospital-admin | ipdDischargeRequests | 4 | ipd_discharge_requests | new |
| hospital-admin | ipdRounds | 7 | ipd_rounds | new |
| hospital-admin | otRequests | 3 | ot_requests | new |
| hospital-admin | icuRequests | 4 | icu_requests | new |
| hospital-admin | icuNotes | 0 | icu_notes | new |
| hospital-admin | icuCharges | 2 | icu_charges | new |
| hospital-admin | diagnosisMaster | 0 | diagnosis_master | new |
| hospital-admin | otRoomMaster | 0 | ot_room_master | new |
| hr | departments | 18 | hr_departments | new |
| hr | designations | 18 | hr_designations | new |
| hr | shifts | 4 | hr_shifts | new |
| hr | leaveTypes | 6 | hr_leave_types | new |
| hr | holidays | 11 | hr_holidays | new |
| hr | salaryComponents | 5 | hr_salary_components | new |
| hr | salaryStructures | 5 | hr_salary_structures | new |
| hr | requisitions | 4 | hr_requisitions | new |
| hr | candidates | 5 | hr_candidates | new |
| hr | interviews | 3 | hr_interviews | new |
| hr | employees | 34 | hr_employees | new |
| hr | documents | 185 | hr_employee_documents | new |
| hr | credentials | 7 | hr_credentials | new |
| hr | onboarding | 25 | hr_onboarding | new |
| hr | assignments | 34 | hr_assignments | new |
| hr | rosters | 1 | hr_rosters | new |
| hr | attendance | 1177 | hr_attendance | new |
| hr | locks | 2 | hr_attendance_locks | new |
| hr | leaves | 3 | hr_leaves | new |
| hr | declarations | 2 | hr_tax_declarations | new |
| hr | payAssign | 26 | hr_salary_assignments | new |
| hr | runs | 1 | hr_payroll_runs | new |
| hr | cycles | 1 | hr_review_cycles | new |
| hr | reviews | 27 | hr_reviews | new |
| hr | compliance | 6 | hr_compliance | new |
| hr | exits | 2 | hr_exits | new |
| hr | history | 20 | hr_history | new |
| hr | weekRosters | 12 | hr_week_rosters | new |
| inventory | categories | 11 | inventory_categories | new |
| inventory | manufacturers | 12 | inventory_manufacturers | new |
| inventory | brands | 15 | inventory_brands | new |
| inventory | units | 13 | inventory_units | new |
| inventory | items | 40 | inventory_items | 0 |
| inventory | history | 41 | inventory_history | new |
| inventory | vendors | 6 | suppliers | 0 |
| inventory | warehouses | 5 | warehouses | new |
| inventory | budgets | 10 | department_budgets | new |
| inventory | batches | 56 | inventory_batches | new |
| inventory | ledger | 118 | stock_movements | new |
| inventory | requests | 15 | stock_requests | new |
| inventory | issues | 14 | stock_issues | new |
| inventory | assets | 2 | inventory_assets | new |
| inventory | prs | 10 | purchase_requests | new |
| inventory | rfqs | 6 | rfqs | new |
| inventory | quotations | 6 | quotations | new |
| inventory | pos | 7 | purchase_orders | new |
| inventory | grns | 6 | grns | new |
| inventory | purchaseReturns | 1 | purchase_returns | new |
| inventory | transfers | 4 | stock_transfers | new |
| inventory | adjustments | 3 | stock_adjustments | new |
| inventory | counts | 1 | stock_counts | new |
| inventory | deptReturns | 1 | department_returns | new |
| inventory | invoices | 1 | supplier_invoices | new |
| finance | packages | 4 | finance_packages | new |
| finance | bills | 10 | invoices | 0 |
| finance | advances | 2 | finance_advances | new |
| finance | payments | 12 | finance_payments | new |
| finance | refunds | 1 | finance_refunds | new |
| finance | discounts | 2 | finance_discounts | new |
| finance | claims | 2 | insurance_claims | 0 |
| finance | vendorBills | 2 | finance_vendor_bills | new |
| finance | expenses | 2 | finance_expenses | new |
| finance | accounts | 2 | finance_accounts | new |
| finance | bankTxns | 14 | finance_bank_transactions | new |
| finance | journals | 28 | finance_journals | new |
| finance | audit | 56 | finance_audit | new |
| pharmacy | dispenses | 9 | pharmacy_dispenses | new |
| pharmacy | bills | 9 | pharmacy_bills | new |
| pharmacy | returns | 0 | pharmacy_returns | new |
| pharmacy | cdChecks | 0 | pharmacy_cd_checks | new |
| pharmacy | awaiting | 0 | pharmacy_awaiting_stock | new |
| pharmacy | audit | 24 | pharmacy_audit | new |

Expected row counts for the child tables are in [03-table-comparison.md](03-table-comparison.md#new-tables). `record_logs` should receive 431 rows.

## Risks

| Risk | What to do |
|---|---|
| The wrong dataset is imported | Decision 1 comes before anything else |
| The store changes after this analysis | Repeat the counts at go-live and compare checksums; stop the application during the import |
| Two sources of truth: old MySQL pages and new tables | Move or retire the old routes in Step 7, including the finance tables that the old code creates by itself |
| A field was missed in the code | All data is covered. Fields that only the code writes were searched automatically for the hospital module, and by hand only for empty lists in HR, inventory, finance and pharmacy. `extra` catches the rest |
| MySQL refuses a delete the screen allows, and the browser keeps retrying | The API must turn the refusal into a clear message (Step 5) |
| Text or number: a few fields hold both, for example vitals and prescription quantity | The API returns numbers. Test the screens that use them |
| Empty text and a missing field both become NULL in date and number columns | The API returns empty text. This affects 12 top-level fields; check them in Step 4 |
| Saving gets slower with 215 tables | Update only the records that changed, and test two users saving together |
| `/api/store` has no login check, and password hashes reach every browser | Fix together with the storage change (Step 6) |
| Patient data and `.env.production` are in git | Confirm the repository is private, change the passwords, and stop tracking both |

## Next step

Step 2 (schema and migration files) starts only after this document is approved and decisions 1, 3, 5 and 6 are answered.
