# 5. Missing relationship report (`store`)

> **Changed on 24 December 2026 (Option A).** The live `medixpro` database on `srv910010` is not the local database this document was compared with: 18 of the 21 tables marked for reuse already hold live records. No existing table is reused or changed. Those 21 tables are created new with the `hms_` prefix: `hms_hospital_profile`, `hms_branches`, `hms_departments`, `hms_buildings`, `hms_floors`, `hms_wards`, `hms_rooms`, `hms_beds`, `hms_staff`, `hms_services`, `hms_patients`, `hms_appointments`, `hms_patient_documents`, `hms_patient_transfers`, `hms_prescriptions`, `hms_medicines`, `hms_medicine_stock_transactions`, `hms_inventory_items`, `hms_suppliers`, `hms_invoices`, `hms_insurance_claims`. The `MAIN` branch and `MB` building keep their IDs. Wherever this folder names one of the 21 tables, read it with the prefix. Results: [06-rehearsal-report.md](06-rehearsal-report.md).

4091 links between records were checked. **149 are broken**, pointing to 72 parent records that are not in the store. Objects keyed by ID, such as the pharmacy medicine links, are included.

| | Count |
|---|---|
| Broken links inside one module (need a parent row for the foreign key) | 91 |
| Broken links between modules (kept and reported) | 58 |
| Missing parents that exist in live-copy under the same ID | 40 |
| Missing parents in neither dataset | 32 |
| Placeholder rows needed | 49 |

live-copy has no broken links of its own.

## How to keep everything

1. **Import every record.** No record is skipped and no link is changed.
2. **Add 49 placeholder rows** so the foreign keys can be enforced. A placeholder holds only the missing ID and `isPlaceholder = 1`; no name or other detail is invented. Tables that need the flag: `staff`, `departments`, `patients`, `beds`, `admissions`, `appointments`, `prescriptions`, `encounters`, `medicines`, `diagnostic_orders`, `equipment`.
3. **Do not send placeholders to the screens.** `/api/store` leaves them out, so lists and totals stay exactly as they are today.
4. **Links between modules keep their value** and stay in the reconciliation report.
5. **Do not copy details from live-copy automatically.** The IDs match, but the record may not be the same one, and 16 of the 40 candidates would clash with a unique number already used in store. A person can fill in a placeholder later.

If you prefer not to have placeholders, the alternative is to leave those foreign keys unenforced. That is simpler, but MySQL could then not stop new broken links.

## Missing parents

| Parent table | Missing ID | In live-copy | Placeholder | Links | Used by |
|---|---|---|---|---|---|
| admissions | admi_mx2s5qs831m4q | no | yes | 1 | dischargeRegs.admissionId (1) |
| admissions | admi_mxe8br65aoxxl | no | yes | 3 | transfers.admissionId (1), ipdEvents.admissionId (2) |
| admissions | admi_mxe8m5kto5vxs | no | yes | 2 | ipdEvents.admissionId (1), ipdDischargeRequests.admissionId (1) |
| appointments | appo_mx08vdcb8fkbd | no | yes | 1 | vitals.appointmentId (1) |
| appointments | appo_mx2zbyfxe1l5b | no | yes | 4 | prescriptions.appointmentId (2), encounters.appointmentId (1), vitals.appointmentId (1) |
| appointments | appo_mx4bhc6my3cqc | no | yes | 1 | encounters.appointmentId (1) |
| appointments | appo_mx9z3r8wekwuj | no | yes | 4 | diagnosticOrders.appointmentId (2), encounters.appointmentId (1), vitals.appointmentId (1) |
| appointments | appo_mxfqx0a9s22i1 | no | yes | 1 | vitals.appointmentId (1) |
| beds | bed-ccu-1-1 | yes | yes | 1 | admissions.bedId (1) |
| beds | bed-ccu-4-1 | yes | yes | 1 | admissions.bedId (1) |
| beds | bed-gen-1-1 | yes | yes | 1 | admissions.bedId (1) |
| beds | bed-gen-3-1 | yes | yes | 1 | ipdEvents.bedId (1) |
| beds | bed-gen-3-2 | yes | yes | 2 | transfers.fromBedId (1), ipdEvents.bedId (1) |
| beds | bed-gen-4-1 | yes | yes | 1 | admissions.bedId (1) |
| departments | dept-emerg | yes | yes | 1 | wards.departmentId (1) |
| departments | dept-ortho | yes | yes | 2 | staff.departmentId (1), services.departmentId (1) |
| departments | dept-peds | yes, but name already used | yes | 2 | wards.departmentId (1), approvalRequests.departmentId (1) |
| diagnostic_orders | diag_mxa9h03x78bhq | no | yes | 1 | samples.orderIds[] (1) |
| diagnostic_orders | diag_mxd20prz9b961 | no | yes | 1 | samples.orderIds[] (1) |
| diagnostic_orders | diag_mxd3rwbnlljt7 | no | yes | 1 | homeCollections.orderIds[] (1) |
| encounters | enco_mxd7tjcf96a8n | no | yes | 1 | pharmacyOrders.encounterId (1) |
| encounters | enco_mxfrkmo8fvwal | no | not needed | 1 | pharmacy.bills.encounterId (1) |
| encounters | enco_mxft1a0d6abgv | no | not needed | 1 | pharmacy.bills.encounterId (1) |
| equipment | equi_mxcxfmj93p8vh | no | yes | 1 | radRooms.equipmentId (1) |
| equipment | equi_mxcxfmj949836 | no | yes | 1 | eqContracts.equipmentId (1) |
| equipment | equi_mxcxfmj9dcatw | no | yes | 1 | radRooms.equipmentId (1) |
| equipment | equi_mxcxfmj9mxc5z | no | yes | 1 | radRooms.equipmentId (1) |
| equipment | equi_mxcxfmj9v7gd5 | no | yes | 1 | radRooms.equipmentId (1) |
| medicines | med-10 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | med-11 | yes | yes | 2 | stockLedger.medicineId (1), pharmacy.links{key} (1) |
| medicines | med-12 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-13 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-14 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-15 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | med-16 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-17 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-18 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-19 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | med-20 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-5 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | med-6 | yes | not needed | 1 | pharmacy.links{key} (1) |
| medicines | med-7 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | med-8 | yes | yes | 2 | stockLedger.medicineId (1), pharmacy.links{key} (1) |
| medicines | med-9 | yes | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | medi_mxenieq6odxvi | no | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | medi_mxenieuusea0j | no | not needed | 3 | pharmacy.dispenses.lines[].medicineId (1), pharmacy.bills.lines[].medicineId (1), pharmacy.links{key} (1) |
| medicines | medi_mxep2ge3gq4d0 | no | not needed | 1 | pharmacy.links{key} (1) |
| patients | pat-10 | yes, but uhid / mrn already used | yes | 9 | admissions.patientId (1), patientDocuments.patientId (1), prescriptions.patientId (2), encounters.patientId (1), vitals.patientId (1), pharmacyOrders.patientId (1), stockLedger.patientId (2) |
| patients | pat-11 | yes, but uhid / mrn already used | yes | 6 | admissions.patientId (1), vitals.patientId (1), pharmacy.dispenses.patientId (2), pharmacy.bills.patientId (2) |
| patients | pat-12 | yes, but uhid / mrn already used | yes | 1 | admissions.patientId (1) |
| patients | pat-5 | yes, but uhid / mrn already used | yes | 3 | patientDocuments.patientId (1), finance.bills.patientId (1), finance.payments.patientId (1) |
| patients | pat-7 | yes, but uhid / mrn already used | not needed | 2 | finance.bills.patientId (1), finance.claims.patientId (1) |
| patients | pat-8 | yes, but uhid / mrn already used | not needed | 2 | finance.bills.patientId (1), finance.discounts.patientId (1) |
| patients | pat-9 | yes, but uhid / mrn already used | yes | 5 | admissions.patientId (1), ipdDischargeRequests.patientId (1), finance.bills.patientId (1), finance.payments.patientId (1), finance.claims.patientId (1) |
| patients | pati_mx08s22jbuxxw | no | yes | 4 | dischargeRegs.patientId (1), vitals.patientId (1), pharmacyOrders.patientId (1), samples.patientId (1) |
| patients | pati_mx49n26zupnhp | no | yes | 15 | diagnosticOrders.patientId (2), encounters.patientId (2), vitals.patientId (1), pharmacyOrders.patientId (2), stockLedger.patientId (2), samples.patientId (2), pharmacy.dispenses.patientId (2), pharmacy.bills.patientId (2) |
| patients | pati_mxd3rwb79u2ik | no | yes | 2 | homeCollections.patientId (1), ipdAdmissionRequests.patientId (1) |
| patients | pati_mxe8keksr159g | no | yes | 2 | ipdEvents.patientId (1), ipdDischargeRequests.patientId (1) |
| pharmacy_orders | phar_mxfrpyxhw882i | no | not needed | 2 | pharmacy.dispenses.orderId (1), pharmacy.bills.orderId (1) |
| pharmacy_orders | phar_mxft2wr75ml0c | no | not needed | 2 | pharmacy.dispenses.orderId (1), pharmacy.bills.orderId (1) |
| prescriptions | pres_mxa1j52q7rt9a | no | yes | 1 | pharmacyOrders.prescriptionId (1) |
| prescriptions | pres_mxa23fknljbqt | no | yes | 1 | pharmacyOrders.prescriptionId (1) |
| prescriptions | pres_mxd7u91q4g0ui | no | yes | 1 | pharmacyOrders.prescriptionId (1) |
| staff | staf_mxd5f3gbphlkz | no | yes | 1 | reportSignatures.staffId (1) |
| staff | staff-s11 | yes, but employeeId already used | yes | 2 | departments.headId (1), costCentres.ownerId (1) |
| staff | staff-s12 | yes, but employeeId already used | yes | 2 | branches.managerId (1), policies.ownerId (1) |
| staff | staff-s13 | yes, but employeeId already used | yes | 2 | policies.ownerId (2) |
| staff | staff-s14 | yes, but employeeId already used | yes | 2 | wards.nurseInChargeId (1), approvalRequests.requesterId (1) |
| staff | staff-s15 | yes, but employeeId already used | yes | 1 | wards.nurseInChargeId (1) |
| staff | staff-s16 | yes, but employeeId already used | yes | 2 | wards.nurseInChargeId (1), approvalRequests.requesterId (1) |
| staff | staff-s5 | yes, but employeeId already used | yes | 1 | samples.doctorId (1) |
| staff | staff-s8 | yes, but employeeId already used | yes | 1 | doctorLeaves.doctorId (1) |

## Broken links by field

| Field | Parent table | Type | Good links | Broken | Records with a broken link |
|---|---|---|---|---|---|
| `hospital-admin.branches[].managerId` | staff | FK | 0 | 1 | branch-main |
| `hospital-admin.departments[].headId` | staff | FK | 3 | 1 | dept-adm |
| `hospital-admin.costCentres[].ownerId` | staff | FK | 3 | 1 | cc-adm |
| `hospital-admin.wards[].departmentId` | departments | FK | 4 | 2 | ward-emg, ward-ped |
| `hospital-admin.wards[].nurseInChargeId` | staff | FK | 0 | 3 | ward-gen, ward-ped, ward-ccu |
| `hospital-admin.staff[].departmentId` | departments | FK | 32 | 1 | staff-s4 |
| `hospital-admin.services[].departmentId` | departments | FK | 50 | 1 | svc-004 |
| `hospital-admin.policies[].ownerId` | staff | FK | 1 | 3 | pol-2, pol-3, pol-4 |
| `hospital-admin.approvalRequests[].departmentId` | departments | FK | 3 | 1 | req-3 |
| `hospital-admin.approvalRequests[].requesterId` | staff | FK | 2 | 2 | req-1, req-3 |
| `hospital-admin.doctorLeaves[].doctorId` | staff | FK | 0 | 1 | leave-1 |
| `hospital-admin.admissions[].patientId` | patients | FK | 6 | 4 | adm-1, adm-2, adm-3, adm-4 |
| `hospital-admin.admissions[].bedId` | beds | FK | 6 | 4 | adm-1, adm-2, adm-3, adm-4 |
| `hospital-admin.patientDocuments[].patientId` | patients | FK | 14 | 2 | doc-3, pati_mx37dwhhxcg18 |
| `hospital-admin.transfers[].admissionId` | admissions | FK | 5 | 1 | tran_mxe8cwj9p4vem |
| `hospital-admin.transfers[].fromBedId` | beds | FK | 5 | 1 | tran_mxe8cwj9p4vem |
| `hospital-admin.dischargeRegs[].admissionId` | admissions | FK | 0 | 1 | disc_mx2s7mugjb82z |
| `hospital-admin.dischargeRegs[].patientId` | patients | FK | 0 | 1 | disc_mx2s7mugjb82z |
| `hospital-admin.prescriptions[].patientId` | patients | FK | 12 | 2 | pres_mx37bhgumjz64, pres_mx38bgu2ada9r |
| `hospital-admin.prescriptions[].appointmentId` | appointments | FK | 8 | 2 | pres_mx37bhgumjz64, pres_mx38bgu2ada9r |
| `hospital-admin.diagnosticOrders[].patientId` | patients | FK | 10 | 2 | diag_mxa1ph0j55es5, diag_mxa1prhr8om7y |
| `hospital-admin.diagnosticOrders[].appointmentId` | appointments | FK | 9 | 2 | diag_mxa1ph0j55es5, diag_mxa1prhr8om7y |
| `hospital-admin.encounters[].patientId` | patients | FK | 18 | 3 | enco_mx376sbeg855a, enco_mx4bzuegko697, enco_mx9zylnorda5g |
| `hospital-admin.encounters[].appointmentId` | appointments | FK | 18 | 3 | enco_mx376sbeg855a, enco_mx4bzuegko697, enco_mx9zylnorda5g |
| `hospital-admin.vitals[].patientId` | patients | FK | 4 | 4 | vit-1, vita_mx379b2pr268e, vita_mxa0we7613h2l, vita_mxfrc7xcklr29 |
| `hospital-admin.vitals[].appointmentId` | appointments | FK | 4 | 4 | vit-1, vita_mx379b2pr268e, vita_mxa0we7613h2l, vita_mxfrc7xcklr29 |
| `hospital-admin.pharmacyOrders[].prescriptionId` | prescriptions | FK | 9 | 3 | phar_mxa23bq22tzzp, phar_mxa28cavh0fgz, phar_mxd7v6oulul3e |
| `hospital-admin.pharmacyOrders[].encounterId` | encounters | FK | 7 | 1 | phar_mxd7v6oulul3e |
| `hospital-admin.pharmacyOrders[].patientId` | patients | FK | 8 | 4 | phar_mx37dwhh3pjaz, phar_mxa23bq22tzzp, phar_mxa28cavh0fgz, phar_mxd7v6oulul3e |
| `hospital-admin.stockLedger[].medicineId` | medicines | FK | 7 | 2 | stoc_mxen6yefombjq, stoc_mxenb3e7r7zth |
| `hospital-admin.stockLedger[].patientId` | patients | FK | 5 | 4 | stoc_mxen6yeeenhv8, stoc_mxen6yefombjq, stoc_mxenb3e58fg2q, stoc_mxenb3e7r7zth |
| `hospital-admin.samples[].patientId` | patients | FK | 1 | 3 | samp_mxctjeetpys29, samp_mxctjefmq1e3f, samp_mxctjefttrby3 |
| `hospital-admin.samples[].doctorId` | staff | FK | 3 | 1 | samp_mxd22l3fw3sz7 |
| `hospital-admin.samples[].orderIds[]` | diagnostic_orders | FK | 2 | 2 | samp_mxctjefttrby3, samp_mxd22l3fw3sz7 |
| `hospital-admin.homeCollections[].patientId` | patients | FK | 0 | 1 | home_mxd3rwc1c0su5 |
| `hospital-admin.homeCollections[].orderIds[]` | diagnostic_orders | FK | 0 | 1 | home_mxd3rwc1c0su5 |
| `hospital-admin.radRooms[].equipmentId` | equipment | FK | 0 | 4 | radR_mxctzfna4vnnu, radR_mxctzfnbt1ox6, radR_mxcu7f51trw92, radR_mxcu7f514jyl1 |
| `hospital-admin.reportSignatures[].staffId` | staff | FK | 0 | 1 | repo_mxd5f3gljjk5h |
| `hospital-admin.eqContracts[].equipmentId` | equipment | FK | 3 | 1 | eqCo_mxcxfmjal36hc |
| `hospital-admin.ipdEvents[].admissionId` | admissions | FK | 35 | 3 | ipdE_mxe8br65vyv9u, ipdE_mxe8cwj9q522q, ipdE_mxe8m5kt5v2t5 |
| `hospital-admin.ipdEvents[].patientId` | patients | FK | 37 | 1 | ipdE_mxe8m5kt5v2t5 |
| `hospital-admin.ipdEvents[].bedId` | beds | FK | 39 | 2 | ipdE_mxe8br65vyv9u, ipdE_mxe8m5kt5v2t5 |
| `hospital-admin.ipdAdmissionRequests[].patientId` | patients | FK | 2 | 1 | ipdA_mxiiq2kbs66mo |
| `hospital-admin.ipdDischargeRequests[].admissionId` | admissions | FK | 3 | 1 | ipdD_mxiisk88mrwhk |
| `hospital-admin.ipdDischargeRequests[].patientId` | patients | FK | 2 | 2 | ipdD_mxiisk88mrwhk, ipdD_mxk9w0bhyb15k |
| `finance.bills[].patientId` | patients | REF | 6 | 4 | bil_mxfylt4pjxpn9, bil_mxfylt4pmbu9j, bil_mxfylt4tpzyfx, bil_mxfylt4vu7b4w |
| `finance.payments[].patientId` | patients | REF | 8 | 2 | pay_mxfylt4piznt6, pay_mxfylt4se2ar3 |
| `finance.discounts[].patientId` | patients | REF | 1 | 1 | dis_mxfylt4w43u3c |
| `finance.claims[].patientId` | patients | REF | 0 | 2 | clm_mxfylt4qv4v06, clm_mxfylt4t995p0 |
| `pharmacy.dispenses[].orderId` | pharmacy_orders | REF | 7 | 2 | dsp_mxfsrylmw4igd, dsp_mxftwqpvxq97z |
| `pharmacy.dispenses[].patientId` | patients | REF | 5 | 4 | dsp_mxfnwgph4chtw, dsp_mxfsrylmw4igd, dsp_mxfstlamgw02l, dsp_mxftwqpvxq97z |
| `pharmacy.dispenses[].lines[].medicineId` | medicines | REF | 6 | 8 | dsp_mxfnwgph4chtw, dsp_mxfsrylmw4igd, dsp_mxfstlamgw02l, dsp_mxftwqpvxq97z |
| `pharmacy.bills[].orderId` | pharmacy_orders | REF | 7 | 2 | phb_mxfsrylmxhb4q, phb_mxftwqpvwpy0j |
| `pharmacy.bills[].patientId` | patients | REF | 5 | 4 | phb_mxfnwgphy59sp, phb_mxfsrylmxhb4q, phb_mxfstlam5i3yx, phb_mxftwqpvwpy0j |
| `pharmacy.bills[].encounterId` | encounters | REF | 3 | 2 | phb_mxfsrylmxhb4q, phb_mxftwqpvwpy0j |
| `pharmacy.bills[].lines[].medicineId` | medicines | REF | 6 | 8 | phb_mxfnwgphy59sp, phb_mxfsrylmxhb4q, phb_mxfstlam5i3yx, phb_mxftwqpvwpy0j |
| `pharmacy.links{key}` | medicines | REF | 5 | 19 | medi_mxep2ge3gq4d0, med-5, med-6, med-7, med-8, med-9 … |

## Other links worth correcting

These are not broken IDs. The migration keeps them as they are; please correct them in the application.

- **4 open admissions** (`adm-1` to `adm-4`) are in beds that no longer exist in the store.
- **Bed `bed-emg-1-1`** is marked Occupied but has no open admission.
- **5 HR employees** point to a staff record that does not point back: `staff-s1` to `staff-s4` and `staf_mxn8h3mu0v6gz`.
