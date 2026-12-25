# 3. Existing and proposed tables

> **Changed on 24 December 2026 (Option A).** The live `medixpro` database on `srv910010` is not the local database this document was compared with: 18 of the 21 tables marked for reuse already hold live records. No existing table is reused or changed. Those 21 tables are created new with the `hms_` prefix: `hms_hospital_profile`, `hms_branches`, `hms_departments`, `hms_buildings`, `hms_floors`, `hms_wards`, `hms_rooms`, `hms_beds`, `hms_staff`, `hms_services`, `hms_patients`, `hms_appointments`, `hms_patient_documents`, `hms_patient_transfers`, `hms_prescriptions`, `hms_medicines`, `hms_medicine_stock_transactions`, `hms_inventory_items`, `hms_suppliers`, `hms_invoices`, `hms_insurance_claims`. The `MAIN` branch and `MB` building keep their IDs. Wherever this folder names one of the 21 tables, read it with the prefix. Results: [06-rehearsal-report.md](06-rehearsal-report.md).

The local MySQL database has 43 tables. Only `users` (16), `branches` (1), `buildings` (1) and `_prisma_migrations` (6) have rows, so changing the empty tables loses no data. Read on 24 December 2026; nothing was changed.

| | Tables |
|---|---|
| Existing, reused with changes | 21 |
| Existing, superseded | 5 |
| Existing, kept as they are | 17 |
| New | 194 |
| Proposed total for the JSON data | 215 |

**Clash to resolve in Step 2:** `branches` and `buildings` each hold one default row, created by an earlier migration. They use the same codes as the JSON records (`MAIN` and `MB`) but different IDs, and the codes must be unique, so the import would fail. Proposal: change the IDs of the two default rows to the JSON IDs (`branch-main`, `bld-mb`), after a database backup. This needs your approval.

## Reused tables: what has to change

"Make optional" lists columns that are required today but that some JSON records, or the placeholder rows in [05](05-missing-relationships.md), do not have.

| Table | Existing columns used | Columns to add | Make optional | Change type | Existing columns with no JSON source |
|---|---|---|---|---|---|
| `appointments` | 11 | departmentId, source, reason, fee, bookedAt, checkedInAt, calledAt, completedAt, followUpDate, skipped, visitNo, plannedEncNo, nurseAckAt, nurseAckBy, rowOrder, extra, isPlaceholder | doctorId, patientId, date, time, updatedAt | date: datetime(3) → DATE; time: varchar(191) → CHAR(5); notes: varchar(191) → TEXT; tokenNumber: varchar(191) → INT | department, roomId |
| `beds` | 8 | reservedFor, statusNote, statusAt, rowOrder, extra, isPlaceholder | roomId, bedNumber |  |  |
| `branches` | 10 | state, managerId, openingTime, closingTime, rowOrder, extra |  |  | managerName |
| `buildings` | 9 | rowOrder, extra |  |  |  |
| `departments` | 7 | code, type, headId, rowOrder, extra, isPlaceholder | name, head, updatedAt | description: varchar(191) → TEXT | head, staffCount, services |
| `floors` | 8 | rowOrder, extra |  |  |  |
| `hospital_profile` | 16 | accreditation, about, rowOrder, extra |  |  |  |
| `insurance_claims` | 7 | no, date, at, billId, billNo, invoiceNo, tpa, claimNo, preauthNo, preauthAmount, approved, deduction, settled, tds, patientShare, remarks, createdBy, submittedBy, query, settledAt, settledBy, settlementRef, toPatient, shortfall, rowOrder, extra | updatedAt | amount: decimal(65,30) → DECIMAL(14,2) | type, notes, createdAt, updatedAt |
| `inventory_items` | 7 | code, categoryId, itemType, genericName, manufacturerId, brandId, unitId, packSize, hsnCode, gstRate, minStock, barcode, createdBy, rowOrder, extra | category, unitType, purchasePrice, sellingPrice | reorderLevel: int → DECIMAL(14,4); maximumLevel: int → DECIMAL(14,4) | category, description, unitType, supplier, purchaseDate, expiryDate, initialQuantity, purchasePrice, sellingPrice, notes |
| `invoices` | 7 | no, invoiceNo, type, appointmentId, admissionId, payerType, insurer, policyNo, tpa, corporate, packageId, gross, discountPct, discount, discountReason, taxable, tax, paid, balance, refunded, claimId, createdBy, finalisedBy, finalisedAt, cancelReason, cancelledBy, cancelledAt, rowOrder, extra | updatedAt | amount: decimal(65,30) → DECIMAL(14,2); date: datetime(3) → DATE; notes: varchar(191) → TEXT | dueDate, updatedAt |
| `medicine_stock_transactions` | 6 | updatedAt, medicineName, reference, orderId, patientId, by, at, rowOrder, extra | previousStock | quantity: int → DECIMAL(14,4); newStock: int → DECIMAL(14,4) | previousStock, notes |
| `medicines` | 13 | strength, stock, rowOrder, extra, isPlaceholder | name, genericName, category, medicineType, medicineForm, purchasePrice, sellingPrice, updatedAt | expiryDate: datetime(3) → DATE; reorderLevel: int → DECIMAL(14,4); sellingPrice: decimal(65,30) → DECIMAL(14,2) | medicineType, description, supplier, manufacturingDate, dosage, sideEffects, precautions, initialQuantity, maximumLevel, purchasePrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight |
| `patient_documents` | 7 | title, notes, verified, fileId, fileType, prescriptionId, encounterId, visitReport, rowOrder, extra | dateOfService, source | fileSize: varchar(191) → INT | dateOfService, source, status, version, actions, category, uploadedBy, tags, description |
| `patient_transfers` | 6 | admissionId, transferType, fromText, toText, transferTime, at, fromBedId, toBedId, fromWard, toWard, fromCategory, toCategory, billingFrom, billingTo, by, rowOrder, extra | patientName | reason: varchar(255) → TEXT; transferDate: datetime → DATE; createdAt: datetime → DATETIME(3); updatedAt: datetime → DATETIME(3) | transferId, patientName, patientUhid, ipdNo, fromDepartment, fromRoom, fromBed, toDepartment, toRoom, toBed, transferBy, status, notes, completedDate |
| `patients` | 41 | uhid, registeredAt, fileRequired, newBorn, suburb, postalDifferent, postalAddress, kinSame, kinAddress, kinSuburb, kinCity, kinCountry, kinCode, payer, branchId, photoFileId, address2, registeredBy, medicalHistory_past, medicalHistory_surgical, medicalHistory_family, medicalHistory_savedAt, socialHistory_smoking, socialHistory_alcohol, socialHistory_tobacco, socialHistory_exercise, socialHistory_notes, socialHistory_savedAt, rowOrder, extra, isPlaceholder | name, email, phone, dob, gender, updatedAt | dob: datetime(3) → DATE; address: varchar(191) → TEXT; hasInsurance: tinyint(1) → VARCHAR(191); isVip: tinyint(1) → VARCHAR(191); policyValidTill: datetime(3) → DATE | name, history, specialization, doctorId, abhaId, annualIncome, birthPlace, district, emergencyContactAddress, emergencyContactAltMobile, employerName, idProofUrl, landline, motherTongue, permanentAddress, permanentCity, permanentCountry, permanentDistrict, permanentPincode, permanentState, photoUrl, policyDocumentUrl, policyRelation, preferredContact, primaryLanguage, referralDoctor, sameAsCurrentAddress, secondaryLanguage |
| `prescriptions` | 8 | appointmentId, advice, encounterId, investigationAdvice, followUpDate, rxNo, approvedAt, signedBy, registrationNo, verificationCode, pdfFileId, pdfFileName, pdfSize, pdfGeneratedAt, notes, writtenOn, manual, enteredBy, enteredByRole, source, admissionId, admissionNo, ipd, cancelReason, cancelledAt, rowOrder, extra, isPlaceholder | patientId, doctorId, prescriptionDate, medications, updatedAt | diagnosis: varchar(191) → TEXT | prescriptionType, notesForPharmacist, medications |
| `rooms` | 10 | rowOrder, extra | department, floor | pricePerDay: decimal(65,30) → DECIMAL(14,2); description: varchar(191) → TEXT | department, floor, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, patientMonitor, ventilator |
| `services` | 7 | code, category, unit, rowOrder, extra | type, duration, price | description: varchar(191) → TEXT | type, duration, price |
| `staff` | 6 | employeeId, name, staffType, departmentId, designation, role, specialization, consultationFee, joiningDate, registrationNo, hrEmployeeId, createdBy, rowOrder, extra, isPlaceholder | firstName, lastName, email, phone, dateOfBirth, gender, department, updatedAt |  | firstName, lastName, dateOfBirth, gender, address, city, postalCode, country, emergencyContact, emergencyPhone, relationship, roleId, department, joinedDate |
| `suppliers` | 10 | code, gstin, pan, address, city, state, pincode, bankName, accountNo, ifsc, accountHolder, paymentTerms, creditDays, approval, createdBy, approvedBy, approvedAt, rowOrder, extra | contact | rating: int → DECIMAL(10,2) | contact, location, description |
| `wards` | 8 | departmentId, nurseInChargeId, rowOrder, extra |  |  | department, nurseInCharge |

Two unique rules need attention:

- `patients.email` is unique today, but only 4 of the 14 store patients have an email, and relatives may share one. Drop the unique rule.
- `patient_transfers.transferId` has no JSON source; leave it empty.

Existing foreign keys on reused tables that must point somewhere else: `appointments.doctorId` (now `doctors`), `prescriptions.doctorId` (now `doctors`), `staff.roleId` (now `roles`). Doctor links must point to `staff`.

## Existing tables that are not reused

| Table | Rows | Proposal | Reason |
|---|---|---|---|
| `_prisma_migrations` | 6 | Keep unchanged | Prisma's own table |
| `activity_logs` | 0 | Keep unchanged | No matching JSON data |
| `ambulances` | 0 | Keep unchanged | No matching JSON data |
| `attendance` | 0 | Superseded | `hr_attendance`. Its key points to old `staff` and it has hours, not in/out times |
| `blood_donors` | 0 | Keep unchanged | No matching JSON data |
| `blood_issues` | 0 | Keep unchanged | No matching JSON data |
| `blood_units` | 0 | Keep unchanged | No matching JSON data |
| `consent_audit_logs` | 0 | Keep unchanged | No matching JSON data |
| `consent_forms` | 0 | Keep unchanged | No matching JSON data |
| `doctors` | 0 | Superseded | `staff` where staffType = Doctor |
| `emergency_calls` | 0 | Keep unchanged | No matching JSON data |
| `inventory_alerts` | 0 | Keep unchanged | No matching JSON data |
| `leave_requests` | 0 | Superseded | `hr_leaves` |
| `medical_profiles` | 0 | Keep, no JSON source | Overlaps patient allergies; review in Step 7 |
| `medicine_batches` | 0 | Superseded | `inventory_batches`, which is per warehouse and also covers non-medicines |
| `notifications` | 0 | Keep unchanged | No matching JSON data |
| `prescription_templates` | 0 | Keep unchanged | No matching JSON data |
| `records` | 0 | Keep unchanged | No matching JSON data |
| `roles` | 0 | Keep unchanged | No matching JSON data |
| `room_allotments` | 0 | Superseded | `admissions` |
| `specializations` | 0 | Keep unchanged | No matching JSON data |
| `users` | 16 | Keep unchanged | Office logins. Doctor and nurse logins go to `staff_logins` |

Superseded tables are left in place, empty, until the old pages that use them are moved (Step 7). No table is dropped.

## Tables the old finance code creates by itself

`backend/src/routes/finance.ts` contains CREATE TABLE statements for `payments`, `journal_entries`, `vendor_bills`, `bank_transactions`, `refund_requests`, `scheme_claims`, `patient_advances` and others. None of them exists in the database yet, but they could appear when an old finance page is opened. The new tables are therefore named `finance_…` so they cannot clash. The old ones must be retired in Step 7, otherwise finance would have two sources of truth.

## New tables

| Module | Table | Primary key | JSON source | Expected rows from store |
|---|---|---|---|---|
| Hospital administration | `cost_centres` | id | hospital-admin.costCentres | 4 |
| Hospital administration | `staff_logins` | staffId | hospital-admin.staff[] (login fields) | 3 |
| Hospital administration | `service_tariffs` | id | hospital-admin.tariffs | 13 |
| Hospital administration | `policies` | id | hospital-admin.policies | 4 |
| Hospital administration | `approval_rules` | id | hospital-admin.approvalRules | 4 |
| Hospital administration | `approval_requests` | id | hospital-admin.approvalRequests | 4 |
| Hospital administration | `reception_settings` | id | hospital-admin.receptionSettings | 1 |
| Hospital administration | `patients_allergies` | (parentId, seq) | hospital-admin.patients[].allergies | 2 |
| Hospital administration | `patients_own_meds` | (parentId, seq) | hospital-admin.patients[].ownMeds | 1 |
| Hospital administration | `patients_stopped_meds` | (parentId, entryKey) | hospital-admin.patients[].stoppedMeds | 0 |
| Hospital administration | `patients_immunizations` | (parentId, seq) | hospital-admin.patients[].immunizations | 0 |
| Hospital administration | `patients_health_issues` | (parentId, seq) | hospital-admin.patients[].healthIssues | 0 |
| Hospital administration | `enquiries` | id | hospital-admin.enquiries | 4 |
| Hospital administration | `doctor_schedules` | id | hospital-admin.doctorSchedules | 4 |
| Hospital administration | `doctor_leaves` | id | hospital-admin.doctorLeaves | 1 |
| Hospital administration | `admissions` | id | hospital-admin.admissions | 10 |
| Hospital administration | `admissions_clearances` | (parentId, entryKey) | hospital-admin.admissions[].clearances | 0 |
| Hospital administration | `discharge_records` | id | hospital-admin.dischargeRegs | 1 |
| Hospital administration | `discharge_records_clearances` | (parentId, entryKey) | hospital-admin.dischargeRegs[].clearances | 0 |
| Hospital administration | `patient_feedback` | id | hospital-admin.feedback | 2 |
| Hospital administration | `prescription_items` | (parentId, seq) | hospital-admin.prescriptions[].items | 22 |
| Hospital administration | `diagnostic_orders` | id | hospital-admin.diagnosticOrders | 12 |
| Hospital administration | `diagnostic_orders_result_rows` | (parentId, seq) | hospital-admin.diagnosticOrders[].resultRows | 7 |
| Hospital administration | `diagnostic_orders_sample_rejections` | (parentId, seq) | hospital-admin.diagnosticOrders[].sampleRejections | 0 |
| Hospital administration | `diagnostic_orders_prep_checks` | (parentId, entryKey) | hospital-admin.diagnosticOrders[].prepChecks | 0 |
| Hospital administration | `diagnostic_orders_prep_values` | (parentId, entryKey) | hospital-admin.diagnosticOrders[].prepValues | 0 |
| Hospital administration | `diagnostic_orders_tracings` | (parentId, seq) | hospital-admin.diagnosticOrders[].tracings | 0 |
| Hospital administration | `diagnostic_orders_critical_calls` | (parentId, seq) | hospital-admin.diagnosticOrders[].criticalCalls | 0 |
| Hospital administration | `diagnostic_orders_amendments` | (parentId, seq) | hospital-admin.diagnosticOrders[].amendments | 0 |
| Hospital administration | `encounters` | id | hospital-admin.encounters | 21 |
| Hospital administration | `encounter_diagnoses` | (parentId, seq) | hospital-admin.encounters[].diagnoses | 14 |
| Hospital administration | `encounters_advice_flags` | (parentId, seq) | hospital-admin.encounters[].adviceFlags | 4 |
| Hospital administration | `encounters_certificates` | (parentId, seq) | hospital-admin.encounters[].certificates | 2 |
| Hospital administration | `encounters_nurse_assessments` | (parentId, seq) | hospital-admin.encounters[].nurseAssessments | 0 |
| Hospital administration | `vitals` | id | hospital-admin.vitals | 8 |
| Hospital administration | `pharmacy_orders` | id | hospital-admin.pharmacyOrders | 12 |
| Hospital administration | `pharmacy_orders_lines` | (parentId, seq) | hospital-admin.pharmacyOrders[].lines | 23 |
| Hospital administration | `lab_samples` | id | hospital-admin.samples | 4 |
| Hospital administration | `lab_samples_order_ids` | (parentId, seq) | hospital-admin.samples[].orderIds | 4 |
| Hospital administration | `lab_samples_prints` | (parentId, seq) | hospital-admin.samples[].prints | 0 |
| Hospital administration | `lab_home_collections` | id | hospital-admin.homeCollections | 1 |
| Hospital administration | `lab_home_collections_order_ids` | (parentId, seq) | hospital-admin.homeCollections[].orderIds | 1 |
| Hospital administration | `lab_home_collections_sample_nos` | (parentId, seq) | hospital-admin.homeCollections[].sampleNos | 1 |
| Hospital administration | `rad_rooms` | id | hospital-admin.radRooms | 4 |
| Hospital administration | `rad_protocols` | id | hospital-admin.radProtocols | 8 |
| Hospital administration | `report_signatures` | id | hospital-admin.reportSignatures | 1 |
| Hospital administration | `report_downloads` | id | hospital-admin.reportDownloads | 0 |
| Hospital administration | `report_downloads_order_ids` | (parentId, seq) | hospital-admin.reportDownloads[].orderIds | 0 |
| Hospital administration | `report_downloads_patient_ids` | (parentId, seq) | hospital-admin.reportDownloads[].patientIds | 0 |
| Hospital administration | `equipment` | id | hospital-admin.equipment | 4 |
| Hospital administration | `equipment_plans` | id | hospital-admin.eqPlans | 4 |
| Hospital administration | `equipment_plans_checklist` | (parentId, seq) | hospital-admin.eqPlans[].checklist | 16 |
| Hospital administration | `equipment_work_orders` | id | hospital-admin.eqWorkOrders | 4 |
| Hospital administration | `equipment_work_orders_checklist` | (parentId, seq) | hospital-admin.eqWorkOrders[].checklist | 16 |
| Hospital administration | `equipment_work_orders_results` | (parentId, entryKey) | hospital-admin.eqWorkOrders[].results | 0 |
| Hospital administration | `equipment_work_orders_missed` | (parentId, seq) | hospital-admin.eqWorkOrders[].missed | 0 |
| Hospital administration | `equipment_contracts` | id | hospital-admin.eqContracts | 4 |
| Hospital administration | `equipment_calibrations` | id | hospital-admin.eqCalibrations | 4 |
| Hospital administration | `equipment_downtimes` | id | hospital-admin.eqDowntimes | 0 |
| Hospital administration | `ipd_events` | id | hospital-admin.ipdEvents | 41 |
| Hospital administration | `ipd_admission_requests` | id | hospital-admin.ipdAdmissionRequests | 3 |
| Hospital administration | `ipd_discharge_requests` | id | hospital-admin.ipdDischargeRequests | 4 |
| Hospital administration | `ipd_rounds` | id | hospital-admin.ipdRounds | 7 |
| Hospital administration | `ot_requests` | id | hospital-admin.otRequests | 3 |
| Hospital administration | `ot_requests_schedule_history` | (parentId, seq) | hospital-admin.otRequests[].scheduleHistory | 0 |
| Hospital administration | `icu_requests` | id | hospital-admin.icuRequests | 4 |
| Hospital administration | `icu_notes` | id | hospital-admin.icuNotes | 0 |
| Hospital administration | `icu_charges` | id | hospital-admin.icuCharges | 2 |
| Hospital administration | `diagnosis_master` | id | hospital-admin.diagnosisMaster | 0 |
| Hospital administration | `ot_room_master` | id | hospital-admin.otRoomMaster | 0 |
| HR | `hr_departments` | id | hr.departments | 18 |
| HR | `hr_designations` | id | hr.designations | 18 |
| HR | `hr_shifts` | id | hr.shifts | 4 |
| HR | `hr_leave_types` | id | hr.leaveTypes | 6 |
| HR | `hr_holidays` | id | hr.holidays | 11 |
| HR | `hr_salary_components` | id | hr.salaryComponents | 5 |
| HR | `hr_salary_structures` | id | hr.salaryStructures | 5 |
| HR | `hr_salary_structures_lines` | (parentId, seq) | hr.salaryStructures[].lines | 19 |
| HR | `hr_requisitions` | id | hr.requisitions | 4 |
| HR | `hr_candidates` | id | hr.candidates | 5 |
| HR | `hr_interviews` | id | hr.interviews | 3 |
| HR | `hr_interviews_panel_ids` | (parentId, seq) | hr.interviews[].panelIds | 4 |
| HR | `hr_employees` | id | hr.employees | 34 |
| HR | `hr_employees_weekly_off` | (parentId, seq) | hr.employees[].weeklyOff | 34 |
| HR | `hr_employee_documents` | id | hr.documents | 185 |
| HR | `hr_credentials` | id | hr.credentials | 7 |
| HR | `hr_onboarding` | id | hr.onboarding | 25 |
| HR | `hr_onboarding_items` | (parentId, seq) | hr.onboarding[].items | 175 |
| HR | `hr_assignments` | id | hr.assignments | 34 |
| HR | `hr_rosters` | id | hr.rosters | 1 |
| HR | `hr_rosters_week_off` | (parentId, seq) | hr.rosters[].weekOff | 2 |
| HR | `hr_attendance` | id | hr.attendance | 1177 |
| HR | `hr_attendance_locks` | id | hr.locks | 2 |
| HR | `hr_leaves` | id | hr.leaves | 3 |
| HR | `hr_tax_declarations` | id | hr.declarations | 2 |
| HR | `hr_salary_assignments` | id | hr.payAssign | 26 |
| HR | `hr_payroll_runs` | id | hr.runs | 1 |
| HR | `hr_payroll_lines` | (parentId, seq) | hr.runs[].lines | 23 |
| HR | `hr_payroll_line_earnings` | (parentId, lineSeq, seq) | hr.runs[].lines[].earnings | 84 |
| HR | `hr_payroll_line_tax_deductions` | (parentId, lineSeq, name) | hr.runs[].lines[].tax.deductions | 30 |
| HR | `hr_payroll_line_deductions` | (parentId, lineSeq, seq) | hr.runs[].lines[].deductions | 53 |
| HR | `hr_review_cycles` | id | hr.cycles | 1 |
| HR | `hr_reviews` | id | hr.reviews | 27 |
| HR | `hr_reviews_goals` | (parentId, seq) | hr.reviews[].goals | 81 |
| HR | `hr_compliance` | id | hr.compliance | 6 |
| HR | `hr_exits` | id | hr.exits | 2 |
| HR | `hr_exits_clearances` | (parentId, seq) | hr.exits[].clearances | 10 |
| HR | `hr_history` | id | hr.history | 20 |
| HR | `hr_week_rosters` | id | hr.weekRosters | 12 |
| HR | `hr_week_roster_cells` | (rosterId, employeeId, dayIndex) | hr.weekRosters[].cells | 224 |
| Inventory and procurement | `inventory_categories` | id | inventory.categories | 11 |
| Inventory and procurement | `inventory_manufacturers` | id | inventory.manufacturers | 12 |
| Inventory and procurement | `inventory_brands` | id | inventory.brands | 15 |
| Inventory and procurement | `inventory_units` | id | inventory.units | 13 |
| Inventory and procurement | `inventory_history` | id | inventory.history | 41 |
| Inventory and procurement | `inventory_history_changes` | (parentId, seq) | inventory.history[].changes | 2 |
| Inventory and procurement | `suppliers_documents` | (parentId, seq) | inventory.vendors[].documents | 11 |
| Inventory and procurement | `warehouses` | id | inventory.warehouses | 5 |
| Inventory and procurement | `warehouses_locations` | (parentId, seq) | inventory.warehouses[].locations | 11 |
| Inventory and procurement | `department_budgets` | id | inventory.budgets | 10 |
| Inventory and procurement | `inventory_batches` | id | inventory.batches | 56 |
| Inventory and procurement | `stock_movements` | id | inventory.ledger | 118 |
| Inventory and procurement | `stock_requests` | id | inventory.requests | 15 |
| Inventory and procurement | `stock_requests_lines` | (parentId, seq) | inventory.requests[].lines | 35 |
| Inventory and procurement | `stock_issues` | id | inventory.issues | 14 |
| Inventory and procurement | `stock_issues_lines` | (parentId, seq) | inventory.issues[].lines | 36 |
| Inventory and procurement | `inventory_assets` | id | inventory.assets | 2 |
| Inventory and procurement | `purchase_requests` | id | inventory.prs | 10 |
| Inventory and procurement | `purchase_requests_attachments` | (parentId, seq) | inventory.prs[].attachments | 0 |
| Inventory and procurement | `purchase_requests_lines` | (parentId, seq) | inventory.prs[].lines | 13 |
| Inventory and procurement | `rfqs` | id | inventory.rfqs | 6 |
| Inventory and procurement | `rfqs_pr_ids` | (parentId, seq) | inventory.rfqs[].prIds | 7 |
| Inventory and procurement | `rfqs_vendor_ids` | (parentId, seq) | inventory.rfqs[].vendorIds | 7 |
| Inventory and procurement | `rfqs_lines` | (parentId, seq) | inventory.rfqs[].lines | 9 |
| Inventory and procurement | `quotations` | id | inventory.quotations | 6 |
| Inventory and procurement | `quotations_lines` | (parentId, seq) | inventory.quotations[].lines | 9 |
| Inventory and procurement | `purchase_orders` | id | inventory.pos | 7 |
| Inventory and procurement | `purchase_orders_pr_ids` | (parentId, seq) | inventory.pos[].prIds | 8 |
| Inventory and procurement | `purchase_orders_lines` | (parentId, seq) | inventory.pos[].lines | 10 |
| Inventory and procurement | `purchase_orders_amendments` | (parentId, seq) | inventory.pos[].amendments | 0 |
| Inventory and procurement | `purchase_orders_amendments_changes` | (parentId, lineSeq, seq) | inventory.pos[].amendments[].changes | 0 |
| Inventory and procurement | `grns` | id | inventory.grns | 6 |
| Inventory and procurement | `grns_lines` | (parentId, seq) | inventory.grns[].lines | 9 |
| Inventory and procurement | `purchase_returns` | id | inventory.purchaseReturns | 1 |
| Inventory and procurement | `purchase_returns_lines` | (parentId, seq) | inventory.purchaseReturns[].lines | 1 |
| Inventory and procurement | `stock_transfers` | id | inventory.transfers | 4 |
| Inventory and procurement | `stock_transfers_lines` | (parentId, seq) | inventory.transfers[].lines | 7 |
| Inventory and procurement | `stock_adjustments` | id | inventory.adjustments | 3 |
| Inventory and procurement | `stock_adjustments_lines` | (parentId, seq) | inventory.adjustments[].lines | 3 |
| Inventory and procurement | `stock_counts` | id | inventory.counts | 1 |
| Inventory and procurement | `stock_counts_lines` | (parentId, seq) | inventory.counts[].lines | 1 |
| Inventory and procurement | `department_returns` | id | inventory.deptReturns | 1 |
| Inventory and procurement | `department_returns_lines` | (parentId, seq) | inventory.deptReturns[].lines | 1 |
| Inventory and procurement | `supplier_invoices` | id | inventory.invoices | 1 |
| Inventory and procurement | `supplier_invoices_grn_ids` | (parentId, seq) | inventory.invoices[].grnIds | 1 |
| Inventory and procurement | `supplier_invoices_payments` | (parentId, seq) | inventory.invoices[].payments | 0 |
| Finance | `finance_packages` | id | finance.packages | 4 |
| Finance | `finance_packages_inclusions` | (parentId, seq) | finance.packages[].inclusions | 18 |
| Finance | `finance_packages_exclusions` | (parentId, seq) | finance.packages[].exclusions | 8 |
| Finance | `invoice_items` | (parentId, seq) | finance.bills[].lines | 24 |
| Finance | `invoices_payments` | (parentId, seq) | finance.bills[].payments | 7 |
| Finance | `finance_advances` | id | finance.advances | 2 |
| Finance | `finance_payments` | id | finance.payments | 12 |
| Finance | `finance_refunds` | id | finance.refunds | 1 |
| Finance | `finance_discounts` | id | finance.discounts | 2 |
| Finance | `finance_vendor_bills` | id | finance.vendorBills | 2 |
| Finance | `finance_expenses` | id | finance.expenses | 2 |
| Finance | `finance_accounts` | id | finance.accounts | 2 |
| Finance | `finance_bank_transactions` | id | finance.bankTxns | 14 |
| Finance | `finance_journals` | id | finance.journals | 28 |
| Finance | `finance_journals_lines` | (parentId, seq) | finance.journals[].lines | 61 |
| Finance | `finance_audit` | id | finance.audit | 56 |
| Pharmacy | `pharmacy_dispenses` | id | pharmacy.dispenses | 9 |
| Pharmacy | `pharmacy_dispenses_lines` | (parentId, seq) | pharmacy.dispenses[].lines | 14 |
| Pharmacy | `pharmacy_dispenses_lines_batches` | (parentId, lineSeq, seq) | pharmacy.dispenses[].lines[].batches | 15 |
| Pharmacy | `pharmacy_bills` | id | pharmacy.bills | 9 |
| Pharmacy | `pharmacy_bills_lines` | (parentId, seq) | pharmacy.bills[].lines | 14 |
| Pharmacy | `pharmacy_bills_lines_batches` | (parentId, lineSeq, seq) | pharmacy.bills[].lines[].batches | 15 |
| Pharmacy | `pharmacy_bills_payments` | (parentId, seq) | pharmacy.bills[].payments | 3 |
| Pharmacy | `pharmacy_returns` | id | pharmacy.returns | 0 |
| Pharmacy | `pharmacy_returns_lines` | (parentId, seq) | pharmacy.returns[].lines | 0 |
| Pharmacy | `pharmacy_cd_checks` | id | pharmacy.cdChecks | 0 |
| Pharmacy | `pharmacy_awaiting_stock` | id | pharmacy.awaiting | 0 |
| Pharmacy | `pharmacy_audit` | id | pharmacy.audit | 24 |
| System | `document_counters` | (module, counterKey) | *.counters | 40 |
| HR | `hr_settings` | section | hr.settings | 6 |
| Pharmacy | `pharmacy_medicine_settings` | medicineId | pharmacy.links + pharmacy.meta | 24 |
| Pharmacy | `pharmacy_grn_moves` | grnId | pharmacy.grnMoves | 4 |
| Pharmacy | `pharmacy_grn_move_items` | (grnId, seq) | pharmacy.grnMoves.&lt;key>.itemIds | 7 |
| System | `record_logs` | (module, listName, recordId, seq) | every log / auditLog / events / history list | 431 |
| System | `stored_files` | id | fileData, finalFileData, pdfData, photo | 15 distinct |
| System | `store_versions` | module | version / updatedAt at the top of each file | 5 |
| System | `migration_runs` | id | - | - |
| System | `migration_failures` | id | - | - |
