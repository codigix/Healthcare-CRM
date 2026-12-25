# 7. JSON storage replaced by MySQL

24 December 2026. The backend no longer reads or writes business data in JSON files. `/api/store` keeps its addresses, requests and answers, but is served from the MySQL tables below.

| Where | State |
|---|---|
| Code in `backend/` | Done |
| Development database on this PC | Done, in use |
| Staging copy of the live database | Import and all tests passed |
| **Live database and live server** | **Not done.** Needs approval, see "Steps for live" |
| JSON files in `backend/data/store` | Unchanged. Remove only after live is verified |

## How it works

- `src/models/storeMapping.ts` turns a document into rows and back, using `scripts/json-to-mysql/mapping.json` (column map, no data).
- `src/services/store.service.ts` applies each change in one transaction, locks the module, and writes only the rows that changed. There is no fallback to JSON: without MySQL the request fails.
- A value that does not fit its column (an unknown field, text where a number belongs, a link to a deleted record, a document number used twice) is kept in the column `extra` of the record. Nothing is lost, and every link in a real column leads to an existing record.
- After changing these tables by hand, run `UPDATE store_versions SET version = version + 1 WHERE module = '...'`, or the application keeps showing what it had.
- The old daily JSON backups are gone with the files. **MySQL needs its own daily backup.**

## Audit of JSON use

| Place | Before | Now |
|---|---|---|
| `store.service.ts`, `GET/POST /api/store/*` | read and wrote `data/store/<module>.json` and `backups/` | MySQL |
| `config/env.ts`, `STORE_DIR` | folder of the files | removed |
| All other API routes | MySQL already | unchanged |
| `scripts/json-to-mysql/mapping.json` | column map | stays: configuration |
| `scripts/import-store.ts`, `scripts/migrate-json-to-mysql.js` | import | stay until live is done: run by hand only |
| `package.json`, `tsconfig.json` | configuration | stay |
| `.wwebjs_auth/`, `uploads/` | WhatsApp session, uploaded files | stay |

## Changes proposed for live

| Change | Why |
|---|---|
| Fill the empty column `extra` in 418 imported rows | Keeps the difference between "empty" and "missing", so screens get exactly the same data. No other column changes |
| `appointments.notes` and `prescriptions.medications` to TEXT | Finishing a consultation fails without it |

Pharmacy refill requests are not part of this phase: their table is not created and the feature stays unavailable.

The second one is in `backend/database/pending-changes.sql`. No table for the JSON data is missing.

## Steps for live

1. Stop data entry. Compare the JSON files **on the live server** with the approved files: if the hospital kept working there after the import, that newer data must be reconciled first.
2. Back up MySQL, restore the backup into a separate database, and compare all tables. Copy the JSON files to the backup folder.
3. Run `npm run store:import -- --env .env --expect-host srv910010` (shows only). Add `--apply` when it reports no difference. It stops by itself if MySQL and the files differ.
4. Run `database/pending-changes.sql`, deploy, and test.
5. Remove the JSON files, also from git: they contain patient data.

## Records

2665 records in 127 lists; every count is equal. Counted in the development database. The live import of the same files was verified on 24 December (chapter 6).

### hospital-admin.json

| List in the JSON | MySQL table | Detail tables | JSON | MySQL |
|---|---|---|---:|---:|
| hospitalProfile | `hms_hospital_profile` | - | 1 | 1 |
| branches | `hms_branches` | - | 1 | 1 |
| departments | `hms_departments` | - | 16 | 16 |
| costCentres | `cost_centres` | - | 4 | 4 |
| buildings | `hms_buildings` | - | 2 | 2 |
| floors | `hms_floors` | - | 4 | 4 |
| wards | `hms_wards` | - | 6 | 6 |
| rooms | `hms_rooms` | - | 8 | 8 |
| beds | `hms_beds` | - | 19 | 19 |
| staff | `hms_staff` | `staff_logins` | 33 | 33 |
| services | `hms_services` | - | 51 | 51 |
| tariffs | `service_tariffs` | - | 13 | 13 |
| policies | `policies` | - | 4 | 4 |
| approvalRules | `approval_rules` | - | 4 | 4 |
| approvalRequests | `approval_requests` | - | 4 | 4 |
| receptionSettings | `reception_settings` | - | 1 | 1 |
| patients | `hms_patients` | `patients_allergies`, `patients_own_meds`, `patients_stopped_meds`, `patients_immunizations`, `patients_health_issues` | 14 | 14 |
| enquiries | `enquiries` | - | 4 | 4 |
| doctorSchedules | `doctor_schedules` | - | 4 | 4 |
| doctorLeaves | `doctor_leaves` | - | 1 | 1 |
| appointments | `hms_appointments` | - | 26 | 26 |
| admissions | `admissions` | `admissions_clearances` | 10 | 10 |
| patientDocuments | `hms_patient_documents` | - | 16 | 16 |
| transfers | `hms_patient_transfers` | - | 6 | 6 |
| dischargeRegs | `discharge_records` | `discharge_records_clearances` | 1 | 1 |
| feedback | `patient_feedback` | - | 2 | 2 |
| prescriptions | `hms_prescriptions` | `prescription_items` | 14 | 14 |
| diagnosticOrders | `diagnostic_orders` | `diagnostic_orders_result_rows`, `diagnostic_orders_sample_rejections`, `record_logs`, `diagnostic_orders_prep_checks`, `diagnostic_orders_prep_values`, `diagnostic_orders_tracings`, `diagnostic_orders_critical_calls`, `diagnostic_orders_amendments` | 12 | 12 |
| encounters | `encounters` | `encounter_diagnoses`, `encounters_advice_flags`, `encounters_certificates`, `encounters_nurse_assessments` | 21 | 21 |
| vitals | `vitals` | - | 8 | 8 |
| pharmacyOrders | `pharmacy_orders` | `pharmacy_orders_lines` | 12 | 12 |
| medicineStock | `hms_medicines` | - | 5 | 5 |
| stockLedger | `hms_medicine_stock_transactions` | - | 9 | 9 |
| samples | `lab_samples` | `lab_samples_order_ids`, `lab_samples_prints`, `record_logs` | 4 | 4 |
| homeCollections | `lab_home_collections` | `lab_home_collections_order_ids`, `lab_home_collections_sample_nos`, `record_logs` | 1 | 1 |
| radRooms | `rad_rooms` | - | 4 | 4 |
| radProtocols | `rad_protocols` | - | 8 | 8 |
| reportSignatures | `report_signatures` | - | 1 | 1 |
| reportDownloads | `report_downloads` | `report_downloads_order_ids`, `report_downloads_patient_ids` | 0 | 0 |
| equipment | `equipment` | `record_logs` | 4 | 4 |
| eqPlans | `equipment_plans` | `equipment_plans_checklist` | 4 | 4 |
| eqWorkOrders | `equipment_work_orders` | `equipment_work_orders_checklist`, `equipment_work_orders_results`, `equipment_work_orders_missed` | 4 | 4 |
| eqContracts | `equipment_contracts` | - | 4 | 4 |
| eqCalibrations | `equipment_calibrations` | `record_logs` | 4 | 4 |
| eqDowntimes | `equipment_downtimes` | `record_logs` | 0 | 0 |
| ipdEvents | `ipd_events` | - | 41 | 41 |
| ipdAdmissionRequests | `ipd_admission_requests` | - | 3 | 3 |
| ipdDischargeRequests | `ipd_discharge_requests` | - | 4 | 4 |
| ipdRounds | `ipd_rounds` | - | 7 | 7 |
| otRequests | `ot_requests` | `record_logs`, `ot_requests_schedule_history` | 3 | 3 |
| icuRequests | `icu_requests` | - | 4 | 4 |
| icuNotes | `icu_notes` | - | 0 | 0 |
| icuCharges | `icu_charges` | - | 2 | 2 |
| diagnosisMaster | `diagnosis_master` | - | 0 | 0 |
| otRoomMaster | `ot_room_master` | - | 0 | 0 |

### hr.json

| List in the JSON | MySQL table | Detail tables | JSON | MySQL |
|---|---|---|---:|---:|
| departments | `hr_departments` | - | 18 | 18 |
| designations | `hr_designations` | - | 18 | 18 |
| shifts | `hr_shifts` | - | 4 | 4 |
| leaveTypes | `hr_leave_types` | - | 6 | 6 |
| holidays | `hr_holidays` | - | 11 | 11 |
| salaryComponents | `hr_salary_components` | - | 5 | 5 |
| salaryStructures | `hr_salary_structures` | `hr_salary_structures_lines` | 5 | 5 |
| requisitions | `hr_requisitions` | `record_logs` | 4 | 4 |
| candidates | `hr_candidates` | `record_logs` | 5 | 5 |
| interviews | `hr_interviews` | `hr_interviews_panel_ids` | 3 | 3 |
| employees | `hr_employees` | `hr_employees_weekly_off`, `record_logs` | 34 | 34 |
| documents | `hr_employee_documents` | - | 185 | 185 |
| credentials | `hr_credentials` | `record_logs` | 7 | 7 |
| onboarding | `hr_onboarding` | `hr_onboarding_items`, `record_logs` | 25 | 25 |
| assignments | `hr_assignments` | - | 34 | 34 |
| rosters | `hr_rosters` | `hr_rosters_week_off` | 1 | 1 |
| attendance | `hr_attendance` | - | 1177 | 1177 |
| locks | `hr_attendance_locks` | `record_logs` | 2 | 2 |
| leaves | `hr_leaves` | `record_logs` | 3 | 3 |
| declarations | `hr_tax_declarations` | `record_logs` | 2 | 2 |
| payAssign | `hr_salary_assignments` | `record_logs` | 26 | 26 |
| runs | `hr_payroll_runs` | `hr_payroll_lines`, `hr_payroll_line_earnings`, `hr_payroll_line_tax_deductions`, `hr_payroll_line_deductions`, `record_logs` | 1 | 1 |
| cycles | `hr_review_cycles` | `record_logs` | 1 | 1 |
| reviews | `hr_reviews` | `hr_reviews_goals`, `record_logs` | 27 | 27 |
| compliance | `hr_compliance` | `record_logs` | 6 | 6 |
| exits | `hr_exits` | `hr_exits_clearances`, `record_logs` | 2 | 2 |
| history | `hr_history` | - | 20 | 20 |
| weekRosters | `hr_week_rosters` | `hr_week_roster_cells`, `record_logs` | 12 | 12 |

Not lists: `counters` -> `document_counters`, `settings` -> `hr_settings`.

### inventory.json

| List in the JSON | MySQL table | Detail tables | JSON | MySQL |
|---|---|---|---:|---:|
| categories | `inventory_categories` | - | 11 | 11 |
| manufacturers | `inventory_manufacturers` | - | 12 | 12 |
| brands | `inventory_brands` | - | 15 | 15 |
| units | `inventory_units` | - | 13 | 13 |
| items | `hms_inventory_items` | - | 40 | 40 |
| history | `inventory_history` | `inventory_history_changes` | 41 | 41 |
| vendors | `hms_suppliers` | `suppliers_documents`, `record_logs` | 6 | 6 |
| warehouses | `warehouses` | `warehouses_locations` | 5 | 5 |
| budgets | `department_budgets` | - | 10 | 10 |
| batches | `inventory_batches` | - | 56 | 56 |
| ledger | `stock_movements` | - | 118 | 118 |
| requests | `stock_requests` | `stock_requests_lines`, `record_logs` | 15 | 15 |
| issues | `stock_issues` | `stock_issues_lines`, `record_logs` | 14 | 14 |
| assets | `inventory_assets` | `record_logs` | 2 | 2 |
| prs | `purchase_requests` | `purchase_requests_attachments`, `purchase_requests_lines`, `record_logs` | 10 | 10 |
| rfqs | `rfqs` | `rfqs_pr_ids`, `rfqs_vendor_ids`, `rfqs_lines`, `record_logs` | 6 | 6 |
| quotations | `quotations` | `quotations_lines`, `record_logs` | 6 | 6 |
| pos | `purchase_orders` | `purchase_orders_pr_ids`, `purchase_orders_lines`, `purchase_orders_amendments`, `purchase_orders_amendments_changes`, `record_logs` | 7 | 7 |
| grns | `grns` | `grns_lines`, `record_logs` | 6 | 6 |
| purchaseReturns | `purchase_returns` | `purchase_returns_lines`, `record_logs` | 1 | 1 |
| transfers | `stock_transfers` | `stock_transfers_lines`, `record_logs` | 4 | 4 |
| adjustments | `stock_adjustments` | `stock_adjustments_lines`, `record_logs` | 3 | 3 |
| counts | `stock_counts` | `stock_counts_lines`, `record_logs` | 1 | 1 |
| deptReturns | `department_returns` | `department_returns_lines`, `record_logs` | 1 | 1 |
| invoices | `supplier_invoices` | `supplier_invoices_grn_ids`, `supplier_invoices_payments`, `record_logs` | 1 | 1 |

Not lists: `counters` -> `document_counters`.

### finance.json

| List in the JSON | MySQL table | Detail tables | JSON | MySQL |
|---|---|---|---:|---:|
| packages | `finance_packages` | `finance_packages_inclusions`, `finance_packages_exclusions`, `record_logs` | 4 | 4 |
| bills | `hms_invoices` | `invoice_items`, `invoices_payments`, `record_logs` | 10 | 10 |
| advances | `finance_advances` | `record_logs` | 2 | 2 |
| payments | `finance_payments` | - | 12 | 12 |
| refunds | `finance_refunds` | `record_logs` | 1 | 1 |
| discounts | `finance_discounts` | `record_logs` | 2 | 2 |
| claims | `hms_insurance_claims` | `record_logs` | 2 | 2 |
| vendorBills | `finance_vendor_bills` | `record_logs` | 2 | 2 |
| expenses | `finance_expenses` | `record_logs` | 2 | 2 |
| accounts | `finance_accounts` | `record_logs` | 2 | 2 |
| bankTxns | `finance_bank_transactions` | - | 14 | 14 |
| journals | `finance_journals` | `finance_journals_lines` | 28 | 28 |
| audit | `finance_audit` | - | 56 | 56 |

Not lists: `counters` -> `document_counters`.

### pharmacy.json

| List in the JSON | MySQL table | Detail tables | JSON | MySQL |
|---|---|---|---:|---:|
| dispenses | `pharmacy_dispenses` | `pharmacy_dispenses_lines`, `pharmacy_dispenses_lines_batches` | 9 | 9 |
| bills | `pharmacy_bills` | `pharmacy_bills_lines`, `pharmacy_bills_lines_batches`, `pharmacy_bills_payments`, `record_logs` | 9 | 9 |
| returns | `pharmacy_returns` | `pharmacy_returns_lines`, `record_logs` | 0 | 0 |
| cdChecks | `pharmacy_cd_checks` | - | 0 | 0 |
| awaiting | `pharmacy_awaiting_stock` | - | 0 | 0 |
| audit | `pharmacy_audit` | - | 24 | 24 |

Not lists: `counters` -> `document_counters`, `links` and `meta` -> `pharmacy_medicine_settings`, `grnMoves` -> `pharmacy_grn_moves`, `pharmacy_grn_move_items`.

## Tests

| Test | Result |
|---|---|
| Import on a staging copy: only `extra` changes in all 261 tables; a repeat changes nothing; an edited payment or a wrong server stops it | Pass |
| 1,233 random edits through two servers at once, compared with the old merge logic | All equal, none refused |
| 40 people saving at the same moment | 40 of 40 kept |
| Data after a restart, all 5 modules | Equal |
| Foreign keys checked with SQL (6,027 links) | 0 broken |
| 18 workflows run with the frontend's own code: registration, OPD, prescription, laboratory, radiology, dispensing, billing, refund, expense, admission, bed transfer, OT request, stock, leave, payslip, staff login | Pass |
| Consultation, refills and simultaneous use, with the pending table changes applied | 22 of 22 |
| 448 API requests compared with the old backend | 384 equal; the others are explained: 54 known, 2 registration rules, 5 field order only, 3 an invented list that is refused |
| 32 module pages in a browser, and a form saved through one | No errors |

Not tested: the live database, every one of the roughly 650 pages, and the demo accounts' passwords.

## Deploying to the live server

The deployment stops, without changing anything, until this server's JSON data is confirmed to be in MySQL:

1. Pause data entry on the live website and copy `backend/data/store` from the server.
2. Compare it with MySQL, approve the differences, add the missing records.
3. Check that `backend/.env` on the server has `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT` (5003, as in `frontend/.env.production`) and `JWT_SECRET`.
4. On the server: `touch /var/www/Healthcare-CRM/backend/data/.moved-to-mysql`, then run the deployment again from GitHub Actions.

`backend/data`, `backend/uploads` and `backend/.env.production` are no longer in git. The deployment leaves them on the server and copies `backend/data` to the home folder first.
