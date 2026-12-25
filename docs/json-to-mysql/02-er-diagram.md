# 2. Proposed ER diagrams

> **Changed on 24 December 2026 (Option A).** The live `medixpro` database on `srv910010` is not the local database this document was compared with: 18 of the 21 tables marked for reuse already hold live records. No existing table is reused or changed. Those 21 tables are created new with the `hms_` prefix: `hms_hospital_profile`, `hms_branches`, `hms_departments`, `hms_buildings`, `hms_floors`, `hms_wards`, `hms_rooms`, `hms_beds`, `hms_staff`, `hms_services`, `hms_patients`, `hms_appointments`, `hms_patient_documents`, `hms_patient_transfers`, `hms_prescriptions`, `hms_medicines`, `hms_medicine_stock_transactions`, `hms_inventory_items`, `hms_suppliers`, `hms_invoices`, `hms_insurance_claims`. The `MAIN` branch and `MB` building keep their IDs. Wherever this folder names one of the 21 tables, read it with the prefix. Results: [06-rehearsal-report.md](06-rehearsal-report.md).

215 tables are too many for one readable picture, so there is one overview and one diagram per area. Only key columns are shown; all columns are in [01-field-mapping.md](01-field-mapping.md).

- Solid line: enforced foreign key. Dotted line: indexed link between modules, checked but not enforced.
- Patients, staff, appointments and admissions appear in several diagrams; they are the same table.

## Overview: how the modules connect

```mermaid
erDiagram
  staff |o--o{ departments : "headId"
  departments |o--o{ staff : "departmentId"
  hr_employees |o..o{ staff : "hrEmployeeId"
  patients |o--o{ appointments : "patientId"
  staff |o--o{ appointments : "doctorId"
  departments |o--o{ appointments : "departmentId"
  patients |o--o{ admissions : "patientId"
  beds |o--o{ admissions : "bedId"
  staff |o--o{ admissions : "doctorId"
  departments |o--o{ admissions : "departmentId"
  patients |o--o{ prescriptions : "patientId"
  staff |o--o{ prescriptions : "doctorId"
  appointments |o--o{ prescriptions : "appointmentId"
  encounters |o--o{ prescriptions : "encounterId"
  admissions |o--o{ prescriptions : "admissionId"
  patients |o--o{ diagnostic_orders : "patientId"
  staff |o--o{ diagnostic_orders : "doctorId"
  appointments |o--o{ diagnostic_orders : "appointmentId"
  encounters |o--o{ diagnostic_orders : "encounterId"
  patients |o--o{ encounters : "patientId"
  staff |o--o{ encounters : "doctorId"
  appointments |o--o{ encounters : "appointmentId"
  departments |o--o{ encounters : "departmentId"
  prescriptions |o--o{ pharmacy_orders : "prescriptionId"
  encounters |o--o{ pharmacy_orders : "encounterId"
  patients |o--o{ pharmacy_orders : "patientId"
  staff |o--o{ pharmacy_orders : "doctorId"
  admissions |o--o{ pharmacy_orders : "admissionId"
  staff |o..o{ hr_employees : "adminStaffId"
  inventory_items |o--o{ inventory_batches : "itemId"
  inventory_items |o--o{ stock_movements : "itemId"
  suppliers |o--o{ purchase_orders : "vendorId"
  purchase_orders |o--o{ grns : "poId"
  suppliers |o--o{ grns : "vendorId"
  patients |o..o{ invoices : "patientId"
  appointments |o..o{ invoices : "appointmentId"
  admissions |o..o{ invoices : "admissionId"
  insurance_claims |o--o{ invoices : "claimId"
  patients |o..o{ finance_payments : "patientId"
  invoices |o--o{ finance_payments : "billId"
  insurance_claims |o--o{ finance_payments : "claimId"
  invoices |o--o{ insurance_claims : "billId"
  patients |o..o{ insurance_claims : "patientId"
  pharmacy_orders |o..o{ pharmacy_dispenses : "orderId"
  patients |o..o{ pharmacy_dispenses : "patientId"
  staff |o..o{ pharmacy_dispenses : "doctorId"
  pharmacy_bills |o--o{ pharmacy_dispenses : "billId"
  pharmacy_orders |o..o{ pharmacy_bills : "orderId"
  patients |o..o{ pharmacy_bills : "patientId"
  staff |o..o{ pharmacy_bills : "doctorId"
  encounters |o..o{ pharmacy_bills : "encounterId"
  admissions |o..o{ pharmacy_bills : "admissionId"
  pharmacy_dispenses |o--o{ pharmacy_bills : "dispenseId"
```

## Hospital structure and master data

```mermaid
erDiagram
  staff |o--o{ branches : "managerId"
  staff |o--o{ departments : "headId"
  departments |o--o{ cost_centres : "departmentId"
  staff |o--o{ cost_centres : "ownerId"
  branches |o--o{ buildings : "branchId"
  buildings |o--o{ floors : "buildingId"
  floors |o--o{ wards : "floorId"
  departments |o--o{ wards : "departmentId"
  staff |o--o{ wards : "nurseInChargeId"
  wards |o--o{ rooms : "wardId"
  rooms |o--o{ beds : "roomId"
  departments |o--o{ staff : "departmentId"
  staff ||--o{ staff_logins : "staffId"
  departments |o--o{ services : "departmentId"
  services |o--o{ service_tariffs : "serviceId"
  departments |o--o{ policies : "departmentId"
  staff |o--o{ policies : "ownerId"
  departments |o--o{ approval_rules : "departmentId"
  departments |o--o{ approval_requests : "departmentId"
  staff |o--o{ approval_requests : "requesterId"
  staff |o--o{ doctor_schedules : "doctorId"
  staff |o--o{ doctor_leaves : "doctorId"
  hospital_profile {
    VARCHAR id PK
  }
  branches {
    VARCHAR id PK
    VARCHAR managerId FK
  }
  departments {
    VARCHAR id PK
    VARCHAR headId FK
  }
  cost_centres {
    VARCHAR id PK
    VARCHAR departmentId FK
    VARCHAR ownerId FK
  }
  buildings {
    VARCHAR id PK
    VARCHAR branchId FK
  }
  floors {
    VARCHAR id PK
    VARCHAR buildingId FK
  }
  wards {
    VARCHAR id PK
    VARCHAR floorId FK
    VARCHAR departmentId FK
    VARCHAR nurseInChargeId FK
  }
  rooms {
    VARCHAR id PK
    VARCHAR wardId FK
  }
  beds {
    VARCHAR id PK
    VARCHAR roomId FK
  }
  staff {
    VARCHAR id PK
    VARCHAR departmentId FK
  }
  staff_logins {
    VARCHAR staffId PK
  }
  services {
    VARCHAR id PK
    VARCHAR departmentId FK
  }
  service_tariffs {
    VARCHAR id PK
    VARCHAR serviceId FK
  }
  policies {
    VARCHAR id PK
    VARCHAR departmentId FK
    VARCHAR ownerId FK
  }
  approval_rules {
    VARCHAR id PK
    VARCHAR departmentId FK
  }
  approval_requests {
    VARCHAR id PK
    VARCHAR departmentId FK
    VARCHAR requesterId FK
  }
  reception_settings {
    VARCHAR id PK
  }
  doctor_schedules {
    VARCHAR id PK
    VARCHAR doctorId FK
  }
  doctor_leaves {
    VARCHAR id PK
    VARCHAR doctorId FK
  }
```

Links to tables outside this diagram: `hr_employees` (from 1 table).

## Patients, visits and in-patient care

```mermaid
erDiagram
  patients ||--o{ patients_allergies : "parentId"
  patients ||--o{ patients_own_meds : "parentId"
  patients ||--o{ patients_stopped_meds : "parentId"
  patients ||--o{ patients_immunizations : "parentId"
  patients ||--o{ patients_health_issues : "parentId"
  patients |o--o{ enquiries : "patientId"
  patients |o--o{ appointments : "patientId"
  staff |o--o{ appointments : "doctorId"
  patients |o--o{ admissions : "patientId"
  beds |o--o{ admissions : "bedId"
  staff |o--o{ admissions : "doctorId"
  admissions ||--o{ admissions_clearances : "parentId"
  beds |o--o{ admissions : "initialBedId"
  patients |o--o{ patient_documents : "patientId"
  patients |o--o{ patient_transfers : "patientId"
  admissions |o--o{ patient_transfers : "admissionId"
  beds |o--o{ patient_transfers : "fromBedId"
  beds |o--o{ patient_transfers : "toBedId"
  admissions |o--o{ discharge_records : "admissionId"
  patients |o--o{ discharge_records : "patientId"
  discharge_records ||--o{ discharge_records_clearances : "parentId"
  staff |o--o{ discharge_records : "doctorId"
  patients |o--o{ patient_feedback : "patientId"
  appointments |o--o{ patient_feedback : "appointmentId"
  admissions |o--o{ ipd_events : "admissionId"
  patients |o--o{ ipd_events : "patientId"
  beds |o--o{ ipd_events : "bedId"
  patients |o--o{ ipd_admission_requests : "patientId"
  staff |o--o{ ipd_admission_requests : "doctorId"
  admissions |o--o{ ipd_admission_requests : "admissionId"
  admissions |o--o{ ipd_discharge_requests : "admissionId"
  patients |o--o{ ipd_discharge_requests : "patientId"
  admissions |o--o{ ipd_rounds : "admissionId"
  patients |o--o{ ipd_rounds : "patientId"
  staff |o--o{ ipd_rounds : "doctorId"
  admissions |o--o{ ot_requests : "admissionId"
  patients |o--o{ ot_requests : "patientId"
  staff |o--o{ ot_requests : "doctorId"
  staff |o--o{ ot_requests : "surgeonId"
  staff |o--o{ ot_requests : "anaesthetistId"
  ot_requests ||--o{ ot_requests_schedule_history : "parentId"
  staff |o--o{ ot_requests_schedule_history : "surgeonId"
  staff |o--o{ ot_requests_schedule_history : "anaesthetistId"
  services |o--o{ ot_requests : "serviceId"
  admissions |o--o{ icu_requests : "admissionId"
  patients |o--o{ icu_requests : "patientId"
  staff |o--o{ icu_requests : "doctorId"
  beds |o--o{ icu_requests : "fromBedId"
  patient_transfers |o--o{ icu_requests : "transferId"
  beds |o--o{ icu_requests : "toBedId"
  admissions |o--o{ icu_notes : "admissionId"
  patients |o--o{ icu_notes : "patientId"
  beds |o--o{ icu_notes : "bedId"
  staff |o--o{ icu_notes : "doctorId"
  admissions |o--o{ icu_charges : "admissionId"
  patients |o--o{ icu_charges : "patientId"
  services |o--o{ icu_charges : "serviceId"
  beds {
    VARCHAR id PK
  }
  staff {
    VARCHAR id PK
  }
  services {
    VARCHAR id PK
  }
  patients {
    VARCHAR id PK
  }
  patients_allergies {
    VARCHAR parentId PK
    INT seq PK
  }
  patients_own_meds {
    VARCHAR parentId PK
    INT seq PK
  }
  patients_stopped_meds {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  patients_immunizations {
    VARCHAR parentId PK
    INT seq PK
  }
  patients_health_issues {
    VARCHAR parentId PK
    INT seq PK
  }
  enquiries {
    VARCHAR id PK
    VARCHAR patientId FK
  }
  appointments {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  admissions {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR bedId FK
    VARCHAR doctorId FK
    VARCHAR initialBedId FK
  }
  admissions_clearances {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  patient_documents {
    VARCHAR id PK
    VARCHAR patientId FK
  }
  patient_transfers {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR admissionId FK
    VARCHAR fromBedId FK
    VARCHAR toBedId FK
  }
  discharge_records {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  discharge_records_clearances {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  patient_feedback {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR appointmentId FK
  }
  ipd_events {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR bedId FK
  }
  ipd_admission_requests {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR admissionId FK
  }
  ipd_discharge_requests {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
  }
  ipd_rounds {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  ot_requests {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR surgeonId FK
    VARCHAR anaesthetistId FK
    VARCHAR serviceId FK
  }
  ot_requests_schedule_history {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR surgeonId FK
    VARCHAR anaesthetistId FK
  }
  icu_requests {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR fromBedId FK
    VARCHAR transferId FK
    VARCHAR toBedId FK
  }
  icu_notes {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR bedId FK
    VARCHAR doctorId FK
  }
  icu_charges {
    VARCHAR id PK
    VARCHAR admissionId FK
    VARCHAR patientId FK
    VARCHAR serviceId FK
  }
  ot_room_master {
    VARCHAR id PK
  }
```

Links to tables outside this diagram: `rooms` (from 1 table), `departments` (from 5 tables), `hr_employees` (from 1 table), `branches` (from 1 table), `prescriptions` (from 1 table), `encounters` (from 1 table).

## Consultation, prescriptions and medicines

```mermaid
erDiagram
  patients |o--o{ appointments : "patientId"
  staff |o--o{ appointments : "doctorId"
  patients |o--o{ admissions : "patientId"
  staff |o--o{ admissions : "doctorId"
  patients |o--o{ prescriptions : "patientId"
  staff |o--o{ prescriptions : "doctorId"
  appointments |o--o{ prescriptions : "appointmentId"
  prescriptions ||--o{ prescription_items : "parentId"
  encounters |o--o{ prescriptions : "encounterId"
  admissions |o--o{ prescriptions : "admissionId"
  patients |o--o{ encounters : "patientId"
  staff |o--o{ encounters : "doctorId"
  appointments |o--o{ encounters : "appointmentId"
  encounters ||--o{ encounter_diagnoses : "parentId"
  encounters ||--o{ encounters_advice_flags : "parentId"
  encounters ||--o{ encounters_certificates : "parentId"
  staff |o--o{ encounters_certificates : "authorizedId"
  encounters ||--o{ encounters_nurse_assessments : "parentId"
  patients |o--o{ vitals : "patientId"
  appointments |o--o{ vitals : "appointmentId"
  prescriptions |o--o{ pharmacy_orders : "prescriptionId"
  encounters |o--o{ pharmacy_orders : "encounterId"
  patients |o--o{ pharmacy_orders : "patientId"
  staff |o--o{ pharmacy_orders : "doctorId"
  pharmacy_orders ||--o{ pharmacy_orders_lines : "parentId"
  admissions |o--o{ pharmacy_orders : "admissionId"
  medicines |o--o{ medicine_stock_transactions : "medicineId"
  pharmacy_orders |o--o{ medicine_stock_transactions : "orderId"
  patients |o--o{ medicine_stock_transactions : "patientId"
  staff {
    VARCHAR id PK
  }
  patients {
    VARCHAR id PK
  }
  appointments {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  admissions {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  prescriptions {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR appointmentId FK
    VARCHAR encounterId FK
    VARCHAR admissionId FK
  }
  prescription_items {
    VARCHAR parentId PK
    INT seq PK
  }
  encounters {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR appointmentId FK
  }
  encounter_diagnoses {
    VARCHAR parentId PK
    INT seq PK
  }
  encounters_advice_flags {
    VARCHAR parentId PK
    INT seq PK
  }
  encounters_certificates {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR authorizedId FK
  }
  encounters_nurse_assessments {
    VARCHAR parentId PK
    INT seq PK
  }
  vitals {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR appointmentId FK
  }
  pharmacy_orders {
    VARCHAR id PK
    VARCHAR prescriptionId FK
    VARCHAR encounterId FK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR admissionId FK
  }
  pharmacy_orders_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  medicines {
    VARCHAR id PK
  }
  medicine_stock_transactions {
    VARCHAR id PK
    VARCHAR medicineId FK
    VARCHAR orderId FK
    VARCHAR patientId FK
  }
  diagnosis_master {
    VARCHAR id PK
  }
```

Links to tables outside this diagram: `departments` (from 4 tables), `hr_employees` (from 1 table), `branches` (from 1 table), `beds` (from 1 table).

## Laboratory, radiology and equipment

```mermaid
erDiagram
  patients |o--o{ diagnostic_orders : "patientId"
  staff |o--o{ diagnostic_orders : "doctorId"
  encounters |o--o{ diagnostic_orders : "encounterId"
  diagnostic_orders ||--o{ diagnostic_orders_result_rows : "parentId"
  diagnostic_orders ||--o{ diagnostic_orders_sample_rejections : "parentId"
  rad_rooms |o--o{ diagnostic_orders : "roomId"
  rad_protocols |o--o{ diagnostic_orders : "protocolId"
  diagnostic_orders ||--o{ diagnostic_orders_prep_checks : "parentId"
  diagnostic_orders ||--o{ diagnostic_orders_prep_values : "parentId"
  diagnostic_orders ||--o{ diagnostic_orders_tracings : "parentId"
  diagnostic_orders ||--o{ diagnostic_orders_critical_calls : "parentId"
  report_signatures |o--o{ diagnostic_orders : "verifiedSignatureId"
  report_signatures |o--o{ diagnostic_orders : "signatureId"
  diagnostic_orders ||--o{ diagnostic_orders_amendments : "parentId"
  patients |o--o{ encounters : "patientId"
  staff |o--o{ encounters : "doctorId"
  patients |o--o{ lab_samples : "patientId"
  staff |o--o{ lab_samples : "doctorId"
  lab_samples ||--o{ lab_samples_order_ids : "parentId"
  diagnostic_orders |o--o{ lab_samples_order_ids : "orderId"
  lab_home_collections |o--o{ lab_samples : "homeCollectionId"
  lab_samples ||--o{ lab_samples_prints : "parentId"
  patients |o--o{ lab_home_collections : "patientId"
  lab_home_collections ||--o{ lab_home_collections_order_ids : "parentId"
  diagnostic_orders |o--o{ lab_home_collections_order_ids : "orderId"
  staff |o--o{ lab_home_collections : "collectorId"
  lab_home_collections ||--o{ lab_home_collections_sample_nos : "parentId"
  equipment |o--o{ rad_rooms : "equipmentId"
  staff |o--o{ report_signatures : "staffId"
  report_downloads ||--o{ report_downloads_order_ids : "parentId"
  diagnostic_orders |o--o{ report_downloads_order_ids : "orderId"
  report_downloads ||--o{ report_downloads_patient_ids : "parentId"
  patients |o--o{ report_downloads_patient_ids : "patientId"
  equipment |o--o{ equipment_plans : "equipmentId"
  equipment_plans ||--o{ equipment_plans_checklist : "parentId"
  equipment_plans |o--o{ equipment_work_orders : "planId"
  equipment |o--o{ equipment_work_orders : "equipmentId"
  equipment_work_orders ||--o{ equipment_work_orders_checklist : "parentId"
  equipment_work_orders ||--o{ equipment_work_orders_results : "parentId"
  equipment_work_orders ||--o{ equipment_work_orders_missed : "parentId"
  equipment |o--o{ equipment_contracts : "equipmentId"
  equipment |o--o{ equipment_calibrations : "equipmentId"
  equipment |o--o{ equipment_downtimes : "equipmentId"
  staff {
    VARCHAR id PK
  }
  patients {
    VARCHAR id PK
  }
  diagnostic_orders {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR encounterId FK
    VARCHAR roomId FK
    VARCHAR protocolId FK
    VARCHAR verifiedSignatureId FK
    VARCHAR signatureId FK
  }
  diagnostic_orders_result_rows {
    VARCHAR parentId PK
    INT seq PK
  }
  diagnostic_orders_sample_rejections {
    VARCHAR parentId PK
    INT seq PK
  }
  diagnostic_orders_prep_checks {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  diagnostic_orders_prep_values {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  diagnostic_orders_tracings {
    VARCHAR parentId PK
    INT seq PK
  }
  diagnostic_orders_critical_calls {
    VARCHAR parentId PK
    INT seq PK
  }
  diagnostic_orders_amendments {
    VARCHAR parentId PK
    INT seq PK
  }
  encounters {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
  }
  lab_samples {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR doctorId FK
    VARCHAR homeCollectionId FK
  }
  lab_samples_order_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR orderId FK
  }
  lab_samples_prints {
    VARCHAR parentId PK
    INT seq PK
  }
  lab_home_collections {
    VARCHAR id PK
    VARCHAR patientId FK
    VARCHAR collectorId FK
  }
  lab_home_collections_order_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR orderId FK
  }
  lab_home_collections_sample_nos {
    VARCHAR parentId PK
    INT seq PK
  }
  rad_rooms {
    VARCHAR id PK
    VARCHAR equipmentId FK
  }
  rad_protocols {
    VARCHAR id PK
  }
  report_signatures {
    VARCHAR id PK
    VARCHAR staffId FK
  }
  report_downloads {
    VARCHAR id PK
  }
  report_downloads_order_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR orderId FK
  }
  report_downloads_patient_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR patientId FK
  }
  equipment {
    VARCHAR id PK
  }
  equipment_plans {
    VARCHAR id PK
    VARCHAR equipmentId FK
  }
  equipment_plans_checklist {
    VARCHAR parentId PK
    INT seq PK
  }
  equipment_work_orders {
    VARCHAR id PK
    VARCHAR planId FK
    VARCHAR equipmentId FK
  }
  equipment_work_orders_checklist {
    VARCHAR parentId PK
    INT seq PK
  }
  equipment_work_orders_results {
    VARCHAR parentId PK
    VARCHAR entryKey PK
  }
  equipment_work_orders_missed {
    VARCHAR parentId PK
    INT seq PK
  }
  equipment_contracts {
    VARCHAR id PK
    VARCHAR equipmentId FK
  }
  equipment_calibrations {
    VARCHAR id PK
    VARCHAR equipmentId FK
  }
  equipment_downtimes {
    VARCHAR id PK
    VARCHAR equipmentId FK
  }
```

Links to tables outside this diagram: `departments` (from 2 tables), `hr_employees` (from 1 table), `branches` (from 1 table), `appointments` (from 2 tables).

## HR

```mermaid
erDiagram
  hr_departments |o--o{ hr_designations : "departmentId"
  hr_salary_structures ||--o{ hr_salary_structures_lines : "parentId"
  hr_departments |o--o{ hr_requisitions : "departmentId"
  hr_designations |o--o{ hr_requisitions : "designationId"
  hr_requisitions |o--o{ hr_candidates : "requisitionId"
  hr_employees |o--o{ hr_candidates : "employeeId"
  hr_candidates |o--o{ hr_interviews : "candidateId"
  hr_requisitions |o--o{ hr_interviews : "requisitionId"
  hr_interviews ||--o{ hr_interviews_panel_ids : "parentId"
  hr_employees |o--o{ hr_interviews_panel_ids : "panelId"
  hr_departments |o--o{ hr_employees : "departmentId"
  hr_designations |o--o{ hr_employees : "designationId"
  hr_shifts |o--o{ hr_employees : "shiftId"
  hr_employees ||--o{ hr_employees_weekly_off : "parentId"
  hr_employees |o--o{ hr_employees : "reportingToId"
  hr_candidates |o--o{ hr_employees : "candidateId"
  hr_employees |o--o{ hr_employee_documents : "employeeId"
  hr_employees |o--o{ hr_credentials : "employeeId"
  hr_employees |o--o{ hr_onboarding : "employeeId"
  hr_onboarding ||--o{ hr_onboarding_items : "parentId"
  hr_employees |o--o{ hr_assignments : "employeeId"
  hr_departments |o--o{ hr_assignments : "departmentId"
  hr_designations |o--o{ hr_assignments : "designationId"
  hr_employees |o--o{ hr_assignments : "reportingToId"
  hr_employees |o--o{ hr_rosters : "employeeId"
  hr_shifts |o--o{ hr_rosters : "shiftId"
  hr_rosters ||--o{ hr_rosters_week_off : "parentId"
  hr_employees |o--o{ hr_attendance : "employeeId"
  hr_employees |o--o{ hr_leaves : "employeeId"
  hr_leave_types |o--o{ hr_leaves : "typeId"
  hr_employees |o--o{ hr_tax_declarations : "employeeId"
  hr_employees |o--o{ hr_salary_assignments : "employeeId"
  hr_salary_structures |o--o{ hr_salary_assignments : "structureId"
  hr_payroll_runs ||--o{ hr_payroll_lines : "parentId"
  hr_employees |o--o{ hr_payroll_lines : "employeeId"
  hr_salary_assignments |o--o{ hr_payroll_lines : "assignmentId"
  hr_salary_structures |o--o{ hr_payroll_lines : "structureId"
  hr_payroll_lines ||--o{ hr_payroll_line_earnings : "line"
  hr_payroll_lines ||--o{ hr_payroll_line_tax_deductions : "parentId"
  hr_payroll_lines ||--o{ hr_payroll_line_deductions : "line"
  hr_review_cycles |o--o{ hr_reviews : "cycleId"
  hr_employees |o--o{ hr_reviews : "employeeId"
  hr_reviews ||--o{ hr_reviews_goals : "parentId"
  hr_employees |o--o{ hr_compliance : "employeeId"
  hr_employees |o--o{ hr_exits : "employeeId"
  hr_exits ||--o{ hr_exits_clearances : "parentId"
  hr_departments |o--o{ hr_week_rosters : "departmentId"
  hr_week_rosters ||--o{ hr_week_roster_cells : "rosterId"
  hr_employees |o--o{ hr_week_roster_cells : "employeeId"
  hr_shifts |o--o{ hr_week_roster_cells : "shiftId"
  hr_departments {
    VARCHAR id PK
  }
  hr_designations {
    VARCHAR id PK
    VARCHAR departmentId FK
  }
  hr_shifts {
    VARCHAR id PK
  }
  hr_leave_types {
    VARCHAR id PK
  }
  hr_holidays {
    VARCHAR id PK
  }
  hr_salary_components {
    VARCHAR id PK
  }
  hr_salary_structures {
    VARCHAR id PK
  }
  hr_salary_structures_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_requisitions {
    VARCHAR id PK
    VARCHAR departmentId FK
    VARCHAR designationId FK
  }
  hr_candidates {
    VARCHAR id PK
    VARCHAR requisitionId FK
    VARCHAR employeeId FK
  }
  hr_interviews {
    VARCHAR id PK
    VARCHAR candidateId FK
    VARCHAR requisitionId FK
  }
  hr_interviews_panel_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR panelId FK
  }
  hr_employees {
    VARCHAR id PK
    VARCHAR departmentId FK
    VARCHAR designationId FK
    VARCHAR shiftId FK
    VARCHAR reportingToId FK
    VARCHAR candidateId FK
  }
  hr_employees_weekly_off {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_employee_documents {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_credentials {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_onboarding {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_onboarding_items {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_assignments {
    VARCHAR id PK
    VARCHAR employeeId FK
    VARCHAR departmentId FK
    VARCHAR designationId FK
    VARCHAR reportingToId FK
  }
  hr_rosters {
    VARCHAR id PK
    VARCHAR employeeId FK
    VARCHAR shiftId FK
  }
  hr_rosters_week_off {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_attendance {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_attendance_locks {
    VARCHAR id PK
  }
  hr_leaves {
    VARCHAR id PK
    VARCHAR employeeId FK
    VARCHAR typeId FK
  }
  hr_tax_declarations {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_salary_assignments {
    VARCHAR id PK
    VARCHAR employeeId FK
    VARCHAR structureId FK
  }
  hr_payroll_runs {
    VARCHAR id PK
  }
  hr_payroll_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR employeeId FK
    VARCHAR assignmentId FK
    VARCHAR structureId FK
  }
  hr_payroll_line_earnings {
    VARCHAR parentId PK
    INT lineSeq PK
    INT seq PK
  }
  hr_payroll_line_tax_deductions {
    VARCHAR parentId PK
    INT lineSeq PK
    VARCHAR name PK
  }
  hr_payroll_line_deductions {
    VARCHAR parentId PK
    INT lineSeq PK
    INT seq PK
  }
  hr_review_cycles {
    VARCHAR id PK
  }
  hr_reviews {
    VARCHAR id PK
    VARCHAR cycleId FK
    VARCHAR employeeId FK
  }
  hr_reviews_goals {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_compliance {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_exits {
    VARCHAR id PK
    VARCHAR employeeId FK
  }
  hr_exits_clearances {
    VARCHAR parentId PK
    INT seq PK
  }
  hr_history {
    VARCHAR id PK
  }
  hr_week_rosters {
    VARCHAR id PK
    VARCHAR departmentId FK
  }
  hr_week_roster_cells {
    VARCHAR rosterId PK
    VARCHAR employeeId PK
    TINYINT dayIndex PK
    VARCHAR shiftId FK
  }
  hr_settings {
    VARCHAR section PK
  }
```

Links to tables outside this diagram: `staff` (from 1 table).

## Inventory and procurement

```mermaid
erDiagram
  inventory_manufacturers |o--o{ inventory_brands : "manufacturerId"
  inventory_categories |o--o{ inventory_items : "categoryId"
  inventory_manufacturers |o--o{ inventory_items : "manufacturerId"
  inventory_brands |o--o{ inventory_items : "brandId"
  inventory_units |o--o{ inventory_items : "unitId"
  inventory_history ||--o{ inventory_history_changes : "parentId"
  suppliers ||--o{ suppliers_documents : "parentId"
  warehouses ||--o{ warehouses_locations : "parentId"
  inventory_items |o--o{ inventory_batches : "itemId"
  warehouses |o--o{ inventory_batches : "warehouseId"
  inventory_items |o--o{ stock_movements : "itemId"
  warehouses |o--o{ stock_movements : "warehouseId"
  warehouses |o--o{ stock_requests : "warehouseId"
  stock_requests ||--o{ stock_requests_lines : "parentId"
  inventory_items |o--o{ stock_requests_lines : "itemId"
  stock_requests |o--o{ stock_issues : "requestId"
  warehouses |o--o{ stock_issues : "warehouseId"
  stock_issues ||--o{ stock_issues_lines : "parentId"
  inventory_items |o--o{ stock_issues_lines : "itemId"
  inventory_batches |o--o{ stock_issues_lines : "batchId"
  inventory_items |o--o{ inventory_assets : "itemId"
  suppliers |o--o{ inventory_assets : "vendorId"
  warehouses |o--o{ inventory_assets : "warehouseId"
  stock_requests |o--o{ purchase_requests : "requestId"
  purchase_requests ||--o{ purchase_requests_attachments : "parentId"
  purchase_requests ||--o{ purchase_requests_lines : "parentId"
  inventory_items |o--o{ purchase_requests_lines : "itemId"
  rfqs ||--o{ rfqs_pr_ids : "parentId"
  purchase_requests |o--o{ rfqs_pr_ids : "prId"
  rfqs ||--o{ rfqs_vendor_ids : "parentId"
  suppliers |o--o{ rfqs_vendor_ids : "vendorId"
  rfqs ||--o{ rfqs_lines : "parentId"
  inventory_items |o--o{ rfqs_lines : "itemId"
  quotations |o--o{ rfqs : "awardedQuotationId"
  rfqs |o--o{ quotations : "rfqId"
  suppliers |o--o{ quotations : "vendorId"
  quotations ||--o{ quotations_lines : "parentId"
  inventory_items |o--o{ quotations_lines : "itemId"
  suppliers |o--o{ purchase_orders : "vendorId"
  purchase_orders ||--o{ purchase_orders_pr_ids : "parentId"
  purchase_requests |o--o{ purchase_orders_pr_ids : "prId"
  rfqs |o--o{ purchase_orders : "rfqId"
  quotations |o--o{ purchase_orders : "quotationId"
  warehouses |o--o{ purchase_orders : "warehouseId"
  purchase_orders ||--o{ purchase_orders_lines : "parentId"
  inventory_items |o--o{ purchase_orders_lines : "itemId"
  purchase_orders ||--o{ purchase_orders_amendments : "parentId"
  purchase_orders_amendments ||--o{ purchase_orders_amendments_changes : "line"
  purchase_orders |o--o{ grns : "poId"
  suppliers |o--o{ grns : "vendorId"
  warehouses |o--o{ grns : "warehouseId"
  grns ||--o{ grns_lines : "parentId"
  inventory_items |o--o{ grns_lines : "itemId"
  inventory_batches |o--o{ grns_lines : "batchId"
  suppliers |o--o{ purchase_returns : "vendorId"
  grns |o--o{ purchase_returns : "grnId"
  purchase_orders |o--o{ purchase_returns : "poId"
  warehouses |o--o{ purchase_returns : "warehouseId"
  purchase_returns ||--o{ purchase_returns_lines : "parentId"
  inventory_items |o--o{ purchase_returns_lines : "itemId"
  inventory_batches |o--o{ purchase_returns_lines : "batchId"
  warehouses |o--o{ stock_transfers : "fromWarehouseId"
  warehouses |o--o{ stock_transfers : "toWarehouseId"
  stock_transfers ||--o{ stock_transfers_lines : "parentId"
  inventory_items |o--o{ stock_transfers_lines : "itemId"
  inventory_batches |o--o{ stock_transfers_lines : "batchId"
  warehouses |o--o{ stock_adjustments : "warehouseId"
  stock_adjustments ||--o{ stock_adjustments_lines : "parentId"
  inventory_batches |o--o{ stock_adjustments_lines : "batchId"
  inventory_items |o--o{ stock_adjustments_lines : "itemId"
  warehouses |o--o{ stock_counts : "warehouseId"
  inventory_categories |o--o{ stock_counts : "categoryId"
  stock_counts ||--o{ stock_counts_lines : "parentId"
  inventory_batches |o--o{ stock_counts_lines : "batchId"
  inventory_items |o--o{ stock_counts_lines : "itemId"
  stock_issues |o--o{ department_returns : "issueId"
  warehouses |o--o{ department_returns : "warehouseId"
  department_returns ||--o{ department_returns_lines : "parentId"
  inventory_items |o--o{ department_returns_lines : "itemId"
  inventory_batches |o--o{ department_returns_lines : "batchId"
  suppliers |o--o{ supplier_invoices : "vendorId"
  purchase_orders |o--o{ supplier_invoices : "poId"
  supplier_invoices ||--o{ supplier_invoices_grn_ids : "parentId"
  grns |o--o{ supplier_invoices_grn_ids : "grnId"
  supplier_invoices ||--o{ supplier_invoices_payments : "parentId"
  inventory_categories {
    VARCHAR id PK
  }
  inventory_manufacturers {
    VARCHAR id PK
  }
  inventory_brands {
    VARCHAR id PK
    VARCHAR manufacturerId FK
  }
  inventory_units {
    VARCHAR id PK
  }
  inventory_items {
    VARCHAR id PK
    VARCHAR categoryId FK
    VARCHAR manufacturerId FK
    VARCHAR brandId FK
    VARCHAR unitId FK
  }
  inventory_history {
    VARCHAR id PK
  }
  inventory_history_changes {
    VARCHAR parentId PK
    INT seq PK
  }
  suppliers {
    VARCHAR id PK
  }
  suppliers_documents {
    VARCHAR parentId PK
    INT seq PK
  }
  warehouses {
    VARCHAR id PK
  }
  warehouses_locations {
    VARCHAR parentId PK
    INT seq PK
  }
  department_budgets {
    VARCHAR id PK
  }
  inventory_batches {
    VARCHAR id PK
    VARCHAR itemId FK
    VARCHAR warehouseId FK
  }
  stock_movements {
    VARCHAR id PK
    VARCHAR itemId FK
    VARCHAR warehouseId FK
  }
  stock_requests {
    VARCHAR id PK
    VARCHAR warehouseId FK
  }
  stock_requests_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
  }
  stock_issues {
    VARCHAR id PK
    VARCHAR requestId FK
    VARCHAR warehouseId FK
  }
  stock_issues_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
    VARCHAR batchId FK
  }
  inventory_assets {
    VARCHAR id PK
    VARCHAR itemId FK
    VARCHAR vendorId FK
    VARCHAR warehouseId FK
  }
  purchase_requests {
    VARCHAR id PK
    VARCHAR requestId FK
  }
  purchase_requests_attachments {
    VARCHAR parentId PK
    INT seq PK
  }
  purchase_requests_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
  }
  rfqs {
    VARCHAR id PK
    VARCHAR awardedQuotationId FK
  }
  rfqs_pr_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR prId FK
  }
  rfqs_vendor_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR vendorId FK
  }
  rfqs_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
  }
  quotations {
    VARCHAR id PK
    VARCHAR rfqId FK
    VARCHAR vendorId FK
  }
  quotations_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
  }
  purchase_orders {
    VARCHAR id PK
    VARCHAR vendorId FK
    VARCHAR rfqId FK
    VARCHAR quotationId FK
    VARCHAR warehouseId FK
  }
  purchase_orders_pr_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR prId FK
  }
  purchase_orders_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
  }
  purchase_orders_amendments {
    VARCHAR parentId PK
    INT seq PK
  }
  purchase_orders_amendments_changes {
    VARCHAR parentId PK
    INT lineSeq PK
    INT seq PK
  }
  grns {
    VARCHAR id PK
    VARCHAR poId FK
    VARCHAR vendorId FK
    VARCHAR warehouseId FK
  }
  grns_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
    VARCHAR batchId FK
  }
  purchase_returns {
    VARCHAR id PK
    VARCHAR vendorId FK
    VARCHAR grnId FK
    VARCHAR poId FK
    VARCHAR warehouseId FK
  }
  purchase_returns_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
    VARCHAR batchId FK
  }
  stock_transfers {
    VARCHAR id PK
    VARCHAR fromWarehouseId FK
    VARCHAR toWarehouseId FK
  }
  stock_transfers_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
    VARCHAR batchId FK
  }
  stock_adjustments {
    VARCHAR id PK
    VARCHAR warehouseId FK
  }
  stock_adjustments_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR batchId FK
    VARCHAR itemId FK
  }
  stock_counts {
    VARCHAR id PK
    VARCHAR warehouseId FK
    VARCHAR categoryId FK
  }
  stock_counts_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR batchId FK
    VARCHAR itemId FK
  }
  department_returns {
    VARCHAR id PK
    VARCHAR issueId FK
    VARCHAR warehouseId FK
  }
  department_returns_lines {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR itemId FK
    VARCHAR batchId FK
  }
  supplier_invoices {
    VARCHAR id PK
    VARCHAR vendorId FK
    VARCHAR poId FK
  }
  supplier_invoices_grn_ids {
    VARCHAR parentId PK
    INT seq PK
    VARCHAR grnId FK
  }
  supplier_invoices_payments {
    VARCHAR parentId PK
    INT seq PK
  }
```

## Finance

```mermaid
erDiagram
  finance_packages ||--o{ finance_packages_inclusions : "parentId"
  finance_packages ||--o{ finance_packages_exclusions : "parentId"
  finance_packages |o--o{ invoices : "packageId"
  invoices ||--o{ invoice_items : "parentId"
  insurance_claims |o--o{ invoices : "claimId"
  invoices ||--o{ invoices_payments : "parentId"
  finance_accounts |o--o{ finance_advances : "accountId"
  finance_advances |o--o{ finance_payments : "advanceId"
  finance_accounts |o--o{ finance_payments : "accountId"
  invoices |o--o{ finance_payments : "billId"
  finance_refunds |o--o{ finance_payments : "refundId"
  insurance_claims |o--o{ finance_payments : "claimId"
  finance_vendor_bills |o--o{ finance_payments : "vendorBillId"
  finance_expenses |o--o{ finance_payments : "expenseId"
  invoices |o--o{ finance_refunds : "billId"
  finance_advances |o--o{ finance_refunds : "advanceId"
  invoices |o--o{ finance_discounts : "billId"
  invoices |o--o{ insurance_claims : "billId"
  finance_accounts |o--o{ finance_expenses : "accountId"
  finance_accounts |o--o{ finance_bank_transactions : "accountId"
  finance_journals ||--o{ finance_journals_lines : "parentId"
  finance_packages {
    VARCHAR id PK
  }
  finance_packages_inclusions {
    VARCHAR parentId PK
    INT seq PK
  }
  finance_packages_exclusions {
    VARCHAR parentId PK
    INT seq PK
  }
  invoices {
    VARCHAR id PK
    VARCHAR packageId FK
    VARCHAR claimId FK
  }
  invoice_items {
    VARCHAR parentId PK
    INT seq PK
  }
  invoices_payments {
    VARCHAR parentId PK
    INT seq PK
  }
  finance_advances {
    VARCHAR id PK
    VARCHAR accountId FK
  }
  finance_payments {
    VARCHAR id PK
    VARCHAR advanceId FK
    VARCHAR accountId FK
    VARCHAR billId FK
    VARCHAR refundId FK
    VARCHAR claimId FK
    VARCHAR vendorBillId FK
    VARCHAR expenseId FK
  }
  finance_refunds {
    VARCHAR id PK
    VARCHAR billId FK
    VARCHAR advanceId FK
  }
  finance_discounts {
    VARCHAR id PK
    VARCHAR billId FK
  }
  insurance_claims {
    VARCHAR id PK
    VARCHAR billId FK
  }
  finance_vendor_bills {
    VARCHAR id PK
  }
  finance_expenses {
    VARCHAR id PK
    VARCHAR accountId FK
  }
  finance_accounts {
    VARCHAR id PK
  }
  finance_bank_transactions {
    VARCHAR id PK
    VARCHAR accountId FK
  }
  finance_journals {
    VARCHAR id PK
  }
  finance_journals_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  finance_audit {
    VARCHAR id PK
  }
```

Links to tables outside this diagram: `patients` (from 6 tables), `appointments` (from 1 table), `admissions` (from 2 tables), `services` (from 1 table), `cost_centres` (from 1 table).

## Pharmacy

```mermaid
erDiagram
  pharmacy_dispenses ||--o{ pharmacy_dispenses_lines : "parentId"
  pharmacy_dispenses_lines ||--o{ pharmacy_dispenses_lines_batches : "line"
  pharmacy_bills |o--o{ pharmacy_dispenses : "billId"
  pharmacy_bills ||--o{ pharmacy_bills_lines : "parentId"
  pharmacy_bills_lines ||--o{ pharmacy_bills_lines_batches : "line"
  pharmacy_bills ||--o{ pharmacy_bills_payments : "parentId"
  pharmacy_dispenses |o--o{ pharmacy_bills : "dispenseId"
  pharmacy_bills |o--o{ pharmacy_returns : "billId"
  pharmacy_returns ||--o{ pharmacy_returns_lines : "parentId"
  pharmacy_grn_moves ||--o{ pharmacy_grn_move_items : "grnId"
  pharmacy_dispenses {
    VARCHAR id PK
    VARCHAR billId FK
  }
  pharmacy_dispenses_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  pharmacy_dispenses_lines_batches {
    VARCHAR parentId PK
    INT lineSeq PK
    INT seq PK
  }
  pharmacy_bills {
    VARCHAR id PK
    VARCHAR dispenseId FK
  }
  pharmacy_bills_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  pharmacy_bills_lines_batches {
    VARCHAR parentId PK
    INT lineSeq PK
    INT seq PK
  }
  pharmacy_bills_payments {
    VARCHAR parentId PK
    INT seq PK
  }
  pharmacy_returns {
    VARCHAR id PK
    VARCHAR billId FK
  }
  pharmacy_returns_lines {
    VARCHAR parentId PK
    INT seq PK
  }
  pharmacy_cd_checks {
    VARCHAR id PK
  }
  pharmacy_awaiting_stock {
    VARCHAR id PK
  }
  pharmacy_audit {
    VARCHAR id PK
  }
  pharmacy_medicine_settings {
    VARCHAR medicineId PK
  }
  pharmacy_grn_moves {
    VARCHAR grnId PK
  }
  pharmacy_grn_move_items {
    VARCHAR grnId PK
    INT seq PK
  }
```

Links to tables outside this diagram: `pharmacy_orders` (from 3 tables), `patients` (from 3 tables), `staff` (from 2 tables), `medicines` (from 4 tables), `inventory_items` (from 7 tables), `inventory_batches` (from 3 tables), `encounters` (from 1 table), `admissions` (from 1 table), `purchase_requests` (from 1 table), `grns` (from 1 table).

## System tables

| Table | Primary key | Holds | Columns |
|---|---|---|---|
| document_counters | (module, counterKey) | *.counters | module VARCHAR(32), counterKey VARCHAR(191), value INT |
| record_logs | (module, listName, recordId, seq) | every log / auditLog / events / history list | module VARCHAR(32), listName VARCHAR(64), recordId VARCHAR(191), seq INT, at DATETIME(3), by VARCHAR(191), role VARCHAR(191), action VARCHAR(191), status VARCHAR(191), location VARCHAR(191), note TEXT, remarks TEXT, detail JSON |
| stored_files | id | fileData, finalFileData, pdfData, photo | id CHAR(36), sha256 CHAR(64), mimeType VARCHAR(100), byteSize INT, content LONGBLOB |
| store_versions | module | version / updatedAt at the top of each file | module VARCHAR(32), version INT, updatedAt DATETIME(3) |
| migration_runs | id | migration tracking | id CHAR(36), sourceFile VARCHAR(255), sourceSha256 CHAR(64), startedAt DATETIME(3), finishedAt DATETIME(3), processed INT, inserted INT, skipped INT, failed INT, status VARCHAR(32) |
| migration_failures | id | migration tracking | id BIGINT, runId CHAR(36), jsonPath VARCHAR(255), recordId VARCHAR(191), reason TEXT, payload JSON |

`record_logs` belongs to records in many tables, so it has no foreign key to its parent; the report checks it instead.
