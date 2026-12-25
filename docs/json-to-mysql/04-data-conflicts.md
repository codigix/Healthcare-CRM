# 4. Data conflict report: `store` and `live-copy`

**Conclusion: do not merge the two.** They are two versions of the hospital that started from the same starter data and were then used separately. The same ID, UHID or bill number often means a different record.

## Overview

|  | store | live-copy |
|---|---|---|
| Patients | 14 | 18 |
| HR employees | 34 | 24 |
| Hospital staff | 33 | 17 |
| Admissions | 10 | 8 |
| Finance bills | 10 (net 125941) | 2 (net 8200) |
| Finance payments list | 12 (net amount 61916) | 1 (net amount 1350) |
| Pharmacy bills | 9 (net 39206) | 0 (net 0) |
| Inventory items / batches | 40 / 56 | 17 / 20 |
| Quantity in stock | 9938 | 5798 |
| Attendance period | 2026-10-01 to 2026-12-23 | 2026-09-01 to 2026-12-09 |

Across all lists: 2665 records in store and 2925 in live-copy. 521 are identical, 1227 have the same ID but different content, 917 are only in store and 1177 are only in live-copy.

**Neither is proven production data.** Outside attendance, 849 of 1,488 store records and 58 of 1,057 live-copy records have IDs in the format the application gives to new records; the rest have fixed IDs that look like starter data. The store has been used far more, but that could also be testing.

## Same number, different record

These numbers must be unique, but both datasets use them for different records. This is what would go wrong in a merge.

| Field | Records that clash | Examples |
|---|---|---|
| `hospital-admin.departments[].code` | 2 | RAD, LAB |
| `hospital-admin.staff[].employeeId` | 13 | EMP-005, EMP-006, EMP-007 |
| `hospital-admin.services[].code` | 10 | LAB-001, LAB-002, LAB-003 |
| `hospital-admin.patients[].uhid` | 10 | UHID-000005, UHID-000006, UHID-000007 |
| `hospital-admin.patients[].mrn` | 10 | MRN-000005, MRN-000006, MRN-000007 |
| `hospital-admin.admissions[].admissionNo` | 2 | IPD-2026-0001, IPD-2026-0002 |
| `hospital-admin.prescriptions[].rxNo` | 2 | RX-2026-0001, RX-2026-0002 |
| `hospital-admin.diagnosticOrders[].requestNo` | 3 | LAB-2026-0001, LAB-2026-0001, LAB-2026-0002 |
| `hospital-admin.encounters[].encounterNo` | 5 | ENC-2026-0001, ENC-2026-0002, ENC-2026-0003 |
| `hospital-admin.samples[].sampleNo` | 2 | SMP-2026-00001, SMP-2026-00002 |
| `hospital-admin.samples[].requestNo` | 2 | LAB-2026-0001, LAB-2026-0001 |
| `hr.employees[].code` | 1 | EMP0024 |
| `hr.leaves[].no` | 1 | LV/26-27/0003 |
| `finance.bills[].no` | 2 | OPD/26-27/0001, IPD/26-27/0001 |
| `finance.payments[].no` | 1 | RCP/26-27/0001 |
| `finance.bankTxns[].no` | 1 | BK/26-27/0001 |
| `finance.journals[].no` | 3 | JV/26-27/0001, JV/26-27/0002, JV/26-27/0003 |

Departments, floors, wards and services also share names under different IDs (departments 5, floors 2, wards 1, services 8).

## Attendance

- 1122 attendance records share an ID, and every one has a different date.
- Compared by employee and day instead, 1112 days exist in both datasets and 1110 of them disagree on status or times.
- Importing both would give an employee two different records for the same day and would change payroll.

## All lists

| Module | List | Store | Live-copy | Identical | Same ID, different content | Only in store | Only in live-copy | Fields that differ (records) |
|---|---|---|---|---|---|---|---|---|
| hospital-admin | hospitalProfile | 1 | 1 | 1 | 0 | 0 | 0 |  |
| hospital-admin | branches | 1 | 1 | 1 | 0 | 0 | 0 |  |
| hospital-admin | departments | 16 | 12 | 4 | 0 | 12 | 8 |  |
| hospital-admin | costCentres | 4 | 11 | 4 | 0 | 0 | 7 |  |
| hospital-admin | buildings | 2 | 2 | 2 | 0 | 0 | 0 |  |
| hospital-admin | floors | 4 | 6 | 4 | 0 | 0 | 2 |  |
| hospital-admin | wards | 6 | 9 | 4 | 0 | 2 | 5 |  |
| hospital-admin | rooms | 8 | 35 | 4 | 0 | 4 | 31 |  |
| hospital-admin | beds | 19 | 81 | 0 | 4 | 15 | 77 | updatedAt (4), status (3), reservedFor (3), statusNote (3), statusAt (3) |
| hospital-admin | staff | 33 | 17 | 0 | 4 | 29 | 13 | registrationNo (4), updatedAt (3), loginEmail (2), loginEnabled (2), passwordSalt (2), passwordHash (2), passwordSetAt (2), consultationFee (2) |
| hospital-admin | services | 51 | 25 | 4 | 0 | 47 | 21 |  |
| hospital-admin | tariffs | 13 | 75 | 4 | 0 | 9 | 71 |  |
| hospital-admin | policies | 4 | 6 | 4 | 0 | 0 | 2 |  |
| hospital-admin | approvalRules | 4 | 7 | 4 | 0 | 0 | 3 |  |
| hospital-admin | approvalRequests | 4 | 4 | 4 | 0 | 0 | 0 |  |
| hospital-admin | receptionSettings | 1 | 1 | 1 | 0 | 0 | 0 |  |
| hospital-admin | patients | 14 | 18 | 0 | 4 | 10 | 14 | registeredAt (4), updatedAt (2), allergies (2), patientType (1), ownMeds (1) |
| hospital-admin | enquiries | 4 | 5 | 4 | 0 | 0 | 1 |  |
| hospital-admin | doctorSchedules | 4 | 88 | 4 | 0 | 0 | 84 |  |
| hospital-admin | doctorLeaves | 1 | 1 | 0 | 1 | 0 | 0 | fromDate (1), toDate (1) |
| hospital-admin | appointments | 26 | 18 | 0 | 4 | 22 | 14 | date (4), bookedAt (4), checkedInAt (4), calledAt (3), completedAt (2), followUpDate (1) |
| hospital-admin | admissions | 10 | 8 | 0 | 4 | 6 | 4 | admittedAt (4), updatedAt (1), dischargeDraft (1), clearances (1) |
| hospital-admin | patientDocuments | 16 | 7 | 0 | 3 | 13 | 4 | docType (3) |
| hospital-admin | transfers | 6 | 0 | 0 | 0 | 6 | 0 |  |
| hospital-admin | dischargeRegs | 1 | 0 | 0 | 0 | 1 | 0 |  |
| hospital-admin | feedback | 2 | 2 | 2 | 0 | 0 | 0 |  |
| hospital-admin | prescriptions | 14 | 2 | 0 | 2 | 12 | 0 | status (2), items (2), issuedAt (2), rxNo (2), approvedAt (2) |
| hospital-admin | diagnosticOrders | 12 | 10 | 0 | 2 | 10 | 8 | updatedAt (2), orderedAt (2), completedAt (2), reportDispatchedAt (2), reportDispatchedBy (2), reviewedAt (1), reviewedBy (1) |
| hospital-admin | encounters | 21 | 5 | 0 | 0 | 21 | 5 |  |
| hospital-admin | vitals | 8 | 5 | 0 | 1 | 7 | 4 | patientId (1), appointmentId (1), recordedAt (1) |
| hospital-admin | pharmacyOrders | 12 | 0 | 0 | 0 | 12 | 0 |  |
| hospital-admin | medicineStock | 5 | 20 | 0 | 4 | 1 | 16 | updatedAt (4), batchNo (4), expiryDate (4), category (4), manufacturer (4), status (4), stock (3) |
| hospital-admin | stockLedger | 9 | 0 | 0 | 0 | 9 | 0 |  |
| hospital-admin | samples | 4 | 2 | 0 | 0 | 4 | 2 |  |
| hospital-admin | homeCollections | 1 | 0 | 0 | 0 | 1 | 0 |  |
| hospital-admin | radRooms | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | radProtocols | 8 | 0 | 0 | 0 | 8 | 0 |  |
| hospital-admin | reportSignatures | 1 | 0 | 0 | 0 | 1 | 0 |  |
| hospital-admin | equipment | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | eqPlans | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | eqWorkOrders | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | eqContracts | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | eqCalibrations | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | ipdEvents | 41 | 2 | 0 | 0 | 41 | 2 |  |
| hospital-admin | ipdAdmissionRequests | 3 | 1 | 0 | 0 | 3 | 1 |  |
| hospital-admin | ipdDischargeRequests | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | ipdRounds | 7 | 0 | 0 | 0 | 7 | 0 |  |
| hospital-admin | otRequests | 3 | 0 | 0 | 0 | 3 | 0 |  |
| hospital-admin | icuRequests | 4 | 0 | 0 | 0 | 4 | 0 |  |
| hospital-admin | icuCharges | 2 | 0 | 0 | 0 | 2 | 0 |  |
| hr | departments | 18 | 11 | 9 | 2 | 7 | 0 | updatedAt (2), head (1) |
| hr | designations | 18 | 15 | 15 | 0 | 3 | 0 |  |
| hr | shifts | 4 | 4 | 4 | 0 | 0 | 0 |  |
| hr | leaveTypes | 6 | 6 | 6 | 0 | 0 | 0 |  |
| hr | holidays | 11 | 10 | 10 | 0 | 1 | 0 |  |
| hr | salaryComponents | 5 | 5 | 4 | 1 | 0 | 0 | pfWage (1) |
| hr | salaryStructures | 5 | 3 | 3 | 0 | 2 | 0 |  |
| hr | requisitions | 4 | 3 | 2 | 1 | 1 | 0 | status (1), log (1), approvedBy (1), approvedAt (1), remarks (1) |
| hr | candidates | 5 | 4 | 4 | 0 | 1 | 0 |  |
| hr | interviews | 3 | 2 | 2 | 0 | 1 | 0 |  |
| hr | employees | 34 | 24 | 22 | 1 | 11 | 1 | status (1) |
| hr | documents | 185 | 153 | 146 | 0 | 39 | 7 |  |
| hr | credentials | 7 | 7 | 7 | 0 | 0 | 0 |  |
| hr | onboarding | 25 | 24 | 23 | 0 | 2 | 1 |  |
| hr | assignments | 34 | 24 | 23 | 0 | 11 | 1 |  |
| hr | rosters | 1 | 0 | 0 | 0 | 1 | 0 |  |
| hr | attendance | 1177 | 1868 | 0 | 1122 | 55 | 746 | date (1122), inTime (1120), outTime (1120), employeeId (749), status (11) |
| hr | locks | 2 | 3 | 2 | 0 | 0 | 1 |  |
| hr | leaves | 3 | 10 | 2 | 0 | 1 | 8 |  |
| hr | declarations | 2 | 2 | 1 | 1 | 0 | 0 | status (1), log (1), verifiedBy (1), verifiedAt (1), verifyRemarks (1) |
| hr | payAssign | 26 | 24 | 1 | 22 | 3 | 1 | prevPfMember (22), endsOn (1) |
| hr | runs | 1 | 0 | 0 | 0 | 1 | 0 |  |
| hr | cycles | 1 | 1 | 0 | 1 | 0 | 0 | log (1) |
| hr | reviews | 27 | 6 | 6 | 0 | 21 | 0 |  |
| hr | compliance | 6 | 6 | 6 | 0 | 0 | 0 |  |
| hr | exits | 2 | 1 | 0 | 1 | 1 | 0 | status (1), clearances (1), log (1), settlement (1), completedAt (1), completedBy (1) |
| hr | history | 20 | 1 | 1 | 0 | 19 | 0 |  |
| hr | weekRosters | 12 | 0 | 0 | 0 | 12 | 0 |  |
| inventory | categories | 11 | 11 | 0 | 11 | 0 | 0 | description (11) |
| inventory | manufacturers | 12 | 11 | 11 | 0 | 1 | 0 |  |
| inventory | brands | 15 | 15 | 15 | 0 | 0 | 0 |  |
| inventory | units | 13 | 13 | 13 | 0 | 0 | 0 |  |
| inventory | items | 40 | 17 | 4 | 13 | 23 | 0 | createdAt (13), updatedAt (13) |
| inventory | history | 41 | 18 | 4 | 14 | 23 | 0 | at (14), recordId (1), action (1), changes (1), note (1) |
| inventory | vendors | 6 | 6 | 6 | 0 | 0 | 0 |  |
| inventory | warehouses | 5 | 5 | 5 | 0 | 0 | 0 |  |
| inventory | budgets | 10 | 10 | 10 | 0 | 0 | 0 |  |
| inventory | batches | 56 | 20 | 16 | 4 | 36 | 0 | qty (4) |
| inventory | ledger | 118 | 51 | 51 | 0 | 67 | 0 |  |
| inventory | requests | 15 | 12 | 12 | 0 | 3 | 0 |  |
| inventory | issues | 14 | 12 | 12 | 0 | 2 | 0 |  |
| inventory | assets | 2 | 2 | 2 | 0 | 0 | 0 |  |
| inventory | prs | 10 | 0 | 0 | 0 | 10 | 0 |  |
| inventory | rfqs | 6 | 0 | 0 | 0 | 6 | 0 |  |
| inventory | quotations | 6 | 0 | 0 | 0 | 6 | 0 |  |
| inventory | pos | 7 | 0 | 0 | 0 | 7 | 0 |  |
| inventory | grns | 6 | 0 | 0 | 0 | 6 | 0 |  |
| inventory | purchaseReturns | 1 | 0 | 0 | 0 | 1 | 0 |  |
| inventory | transfers | 4 | 0 | 0 | 0 | 4 | 0 |  |
| inventory | adjustments | 3 | 0 | 0 | 0 | 3 | 0 |  |
| inventory | counts | 1 | 0 | 0 | 0 | 1 | 0 |  |
| inventory | deptReturns | 1 | 0 | 0 | 0 | 1 | 0 |  |
| inventory | invoices | 1 | 0 | 0 | 0 | 1 | 0 |  |
| finance | packages | 4 | 4 | 4 | 0 | 0 | 0 |  |
| finance | bills | 10 | 2 | 0 | 0 | 10 | 2 |  |
| finance | advances | 2 | 0 | 0 | 0 | 2 | 0 |  |
| finance | payments | 12 | 1 | 0 | 0 | 12 | 1 |  |
| finance | refunds | 1 | 0 | 0 | 0 | 1 | 0 |  |
| finance | discounts | 2 | 0 | 0 | 0 | 2 | 0 |  |
| finance | claims | 2 | 0 | 0 | 0 | 2 | 0 |  |
| finance | vendorBills | 2 | 0 | 0 | 0 | 2 | 0 |  |
| finance | expenses | 2 | 0 | 0 | 0 | 2 | 0 |  |
| finance | accounts | 2 | 2 | 2 | 0 | 0 | 0 |  |
| finance | bankTxns | 14 | 1 | 0 | 0 | 14 | 1 |  |
| finance | journals | 28 | 3 | 0 | 0 | 28 | 3 |  |
| finance | audit | 56 | 5 | 0 | 0 | 56 | 5 |  |
| pharmacy | dispenses | 9 | 0 | 0 | 0 | 9 | 0 |  |
| pharmacy | bills | 9 | 0 | 0 | 0 | 9 | 0 |  |
| pharmacy | audit | 24 | 0 | 0 | 0 | 24 | 0 |  |

## Document number counters

If live-copy is ever chosen as primary, its counters must be used with it. Mixing counters would reuse numbers.

| Module | Counter | Store | Live-copy |
|---|---|---|---|
| hr | REQ/26-27 | 4 | 3 |
| hr | CAN/26-27 | 5 | 4 |
| hr | OFR/26-27 | 2 | 1 |
| hr | LV/26-27 | 3 | 10 |
| hr | EXT/26-27 | 2 | 1 |
| hr | IV/26-27 | 2 | 2 |
| hr | ROS/26-27 | 12 | - |
| hr | PAY/26-27 | 1 | - |
| inventory | SR/26-27 | 15 | 12 |
| inventory | IS/26-27 | 14 | 12 |
| inventory | AST/26-27 | 2 | 2 |
| inventory | PR/26-27 | 10 | - |
| inventory | RFQ/26-27 | 6 | - |
| inventory | QT/26-27 | 6 | - |
| inventory | PO/26-27 | 7 | - |
| inventory | GR/26-27 | 6 | - |
| inventory | GRN/26-27 | 6 | - |
| inventory | PV/26-27 | 1 | - |
| inventory | PI/26-27 | 1 | - |
| inventory | ADJ/26-27 | 3 | - |
| inventory | DR/26-27 | 1 | - |
| inventory | PRT/26-27 | 1 | - |
| inventory | ST/26-27 | 4 | - |
| finance | OPD/26-27 | 8 | 1 |
| finance | ADV/26-27 | 2 | - |
| finance | RCP/26-27 | 10 | 1 |
| finance | BK/26-27 | 13 | 1 |
| finance | JV/26-27 | 28 | 3 |
| finance | DSC/26-27 | 2 | - |
| finance | INV/26-27 | 10 | 2 |
| finance | REF/26-27 | 1 | - |
| finance | IPD/26-27 | 2 | 1 |
| finance | CLM/26-27 | 2 | - |
| finance | AP/26-27 | 2 | - |
| finance | VPY/26-27 | 1 | - |
| finance | EXP/26-27 | 2 | - |
| finance | EPY/26-27 | 1 | - |
| finance | SHF/26-27 | 1 | - |
| pharmacy | PHB/26-27 | 9 | - |
| pharmacy | DSP/26-27 | 9 | - |

## Backups

The five files in `store/backups/` are earlier versions of the same store. Every record in them still exists in the current store, so they add nothing and should not be imported.

## Recommendation

Choose one dataset. Keep the other as an untouched file. If live-copy holds real records entered by staff, take a fresh copy of the live server and plan those records separately, giving them new IDs and numbers.
