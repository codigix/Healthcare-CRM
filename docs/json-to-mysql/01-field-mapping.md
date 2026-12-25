# 1. Field mapping: JSON to MySQL

> **Changed on 24 December 2026 (Option A).** The live `medixpro` database on `srv910010` is not the local database this document was compared with: 18 of the 21 tables marked for reuse already hold live records. No existing table is reused or changed. Those 21 tables are created new with the `hms_` prefix: `hms_hospital_profile`, `hms_branches`, `hms_departments`, `hms_buildings`, `hms_floors`, `hms_wards`, `hms_rooms`, `hms_beds`, `hms_staff`, `hms_services`, `hms_patients`, `hms_appointments`, `hms_patient_documents`, `hms_patient_transfers`, `hms_prescriptions`, `hms_medicines`, `hms_medicine_stock_transactions`, `hms_inventory_items`, `hms_suppliers`, `hms_invoices`, `hms_insurance_claims`. The `MAIN` branch and `MB` building keep their IDs. Wherever this folder names one of the 21 tables, read it with the prefix. Results: [06-rehearsal-report.md](06-rehearsal-report.md).

Every JSON path found in `store/*.json` or `live-copy/*.json` is listed here (2854 paths), plus 367 paths the application can write that do not occur in the data yet.

How to read it

- **Path:** `[]` is a list element, `<key>` is an object used as a dictionary. Paths are relative to `data` in each file.
- **Column names** are the JSON field names, unless an existing MySQL column already holds the same fact.
- **Key:** PK = primary key, UQ = unique, IDX = index, FK = enforced foreign key, REF = indexed link to another module, checked by the reconciliation report but not enforced. Every FK and REF column is indexed.
- **Rows:** how many times the path occurs in `store` / `live-copy`. "code only" means it was found in the application code, not in data.
- `"" ⇄ NULL`: JSON holds empty text; MySQL stores NULL and the API returns empty text again.
- All columns except primary keys are nullable. Every list table also gets `rowOrder` (keeps the list order) and `extra` JSON (catches a field that is not mapped, so nothing is dropped silently). Child tables cascade on delete with their parent.
- The file-level `version` and `updatedAt` go to `store_versions`.


## Hospital administration, reception and clinical (`hospital-admin.json`)

### `hospitalProfile` → `hospital_profile`

Primary key: `id` VARCHAR(191). Records: 1 in store, 1 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 1 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 1 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 1 |  |
| `name` | name | VARCHAR(191) |  | 1 / 1 |  |
| `type` | type | VARCHAR(100) |  | 1 / 1 |  |
| `registrationNo` | registrationNo | VARCHAR(100) |  | 1 / 1 |  |
| `gstNumber` | gstNumber | VARCHAR(50) |  | 1 / 1 |  |
| `email` | email | VARCHAR(191) |  | 1 / 1 |  |
| `phone` | phone | VARCHAR(50) |  | 1 / 1 |  |
| `website` | website | VARCHAR(191) |  | 1 / 1 |  |
| `address` | address | VARCHAR(500) |  | 1 / 1 |  |
| `city` | city | VARCHAR(100) |  | 1 / 1 |  |
| `state` | state | VARCHAR(100) |  | 1 / 1 |  |
| `pincode` | pincode | VARCHAR(20) |  | 1 / 1 |  |
| `establishedYear` | establishedYear | INT |  | 1 / 1 |  |
| `licensedBeds` | totalBedCapacity | INT |  | 1 / 1 | reuses existing column |
| `accreditation` | accreditation | VARCHAR(191) |  | 1 / 1 |  |
| `about` | about | TEXT |  | 1 / 1 |  |

### `branches` → `branches`

Primary key: `id` VARCHAR(191). Records: 1 in store, 1 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 1 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 1 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 1 |  |
| `name` | name | VARCHAR(191) |  | 1 / 1 |  |
| `code` | code | VARCHAR(50) |  | 1 / 1 |  |
| `address` | address | VARCHAR(500) |  | 1 / 1 |  |
| `city` | city | VARCHAR(100) |  | 1 / 1 |  |
| `state` | state | VARCHAR(191) |  | 1 / 1 |  |
| `phone` | phone | VARCHAR(50) |  | 1 / 1 |  |
| `email` | email | VARCHAR(191) |  | 1 / 1 |  |
| `managerId` | managerId | VARCHAR(191) | FK → staff | 1 / 1 |  |
| `openingTime` | openingTime | CHAR(5) |  | 1 / 1 |  |
| `closingTime` | closingTime | CHAR(5) |  | 1 / 1 |  |
| `status` | status | VARCHAR(30) | IDX | 1 / 1 |  |

### `departments` → `departments`

Primary key: `id` VARCHAR(191). Records: 16 in store, 12 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 16 / 12 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 16 / 12 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 16 / 12 |  |
| `name` | name | VARCHAR(191) | UQ | 16 / 12 |  |
| `code` | code | VARCHAR(191) | UQ | 16 / 12 |  |
| `type` | type | VARCHAR(191) |  | 16 / 12 |  |
| `headId` | headId | VARCHAR(191) | FK → staff | 6 / 12 | "" ⇄ NULL |
| `location` | location | VARCHAR(191) |  | 6 / 12 |  |
| `description` | description | TEXT |  | 6 / 12 |  |
| `status` | status | VARCHAR(191) | IDX | 16 / 12 |  |

### `costCentres` → `cost_centres`

Primary key: `id` VARCHAR(191). Records: 4 in store, 11 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 11 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 11 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 11 |  |
| `code` | code | VARCHAR(191) |  | 4 / 11 |  |
| `name` | name | VARCHAR(191) |  | 4 / 11 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 4 / 11 |  |
| `monthlyBudget` | monthlyBudget | DECIMAL(14,2) |  | 4 / 11 |  |
| `mtdSpend` | mtdSpend | DECIMAL(14,2) |  | 4 / 11 |  |
| `ownerId` | ownerId | VARCHAR(191) | FK → staff | 4 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 11 |  |

### `buildings` → `buildings`

Primary key: `id` VARCHAR(191). Records: 2 in store, 2 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 2 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 2 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 2 / 2 |  |
| `branchId` | branchId | VARCHAR(36) | FK → branches | 2 / 2 |  |
| `name` | name | VARCHAR(191) |  | 2 / 2 |  |
| `code` | code | VARCHAR(50) |  | 2 / 2 |  |
| `totalFloors` | totalFloors | INT |  | 2 / 2 |  |
| `description` | description | VARCHAR(500) |  | 2 / 2 |  |
| `status` | status | VARCHAR(30) | IDX | 2 / 2 |  |

### `floors` → `floors`

Primary key: `id` VARCHAR(191). Records: 4 in store, 6 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 4 / 6 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 6 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 6 |  |
| `buildingId` | buildingId | VARCHAR(36) | FK → buildings | 4 / 6 |  |
| `name` | name | VARCHAR(191) |  | 4 / 6 |  |
| `floorNumber` | floorNumber | INT |  | 4 / 6 |  |
| `description` | description | VARCHAR(500) |  | 4 / 6 |  |
| `status` | status | VARCHAR(30) | IDX | 4 / 6 |  |

### `wards` → `wards`

Primary key: `id` VARCHAR(191). Records: 6 in store, 9 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 6 / 9 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 9 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 6 / 9 |  |
| `floorId` | floorId | VARCHAR(36) | FK → floors | 6 / 9 |  |
| `name` | name | VARCHAR(191) |  | 6 / 9 |  |
| `code` | code | VARCHAR(50) |  | 6 / 9 |  |
| `wardType` | wardType | VARCHAR(50) |  | 6 / 9 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 6 / 9 |  |
| `nurseInChargeId` | nurseInChargeId | VARCHAR(191) | FK → staff | 6 / 9 | "" ⇄ NULL |
| `status` | status | VARCHAR(30) | IDX | 6 / 9 |  |

### `rooms` → `rooms`

Primary key: `id` VARCHAR(191). Records: 8 in store, 35 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 8 / 35 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 8 / 35 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 8 / 35 |  |
| `wardId` | wardId | VARCHAR(36) | FK → wards | 8 / 35 |  |
| `roomNumber` | roomNumber | VARCHAR(191) |  | 8 / 35 |  |
| `roomType` | roomType | VARCHAR(191) |  | 8 / 35 |  |
| `capacity` | capacity | INT |  | 8 / 35 |  |
| `pricePerDay` | pricePerDay | DECIMAL(14,2) |  | 8 / 35 |  |
| `status` | status | VARCHAR(191) | IDX | 8 / 35 |  |
| `description` | description | TEXT |  | 8 / 35 |  |

### `beds` → `beds`

Primary key: `id` VARCHAR(191). Records: 19 in store, 81 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 19 / 81 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 19 / 81 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 19 / 81 |  |
| `roomId` | roomId | VARCHAR(191) | FK → rooms | 19 / 81 |  |
| `bedNumber` | bedNumber | VARCHAR(50) |  | 19 / 81 |  |
| `bedType` | bedType | VARCHAR(50) |  | 19 / 81 |  |
| `status` | status | VARCHAR(30) | IDX | 19 / 81 |  |
| `notes` | notes | VARCHAR(500) |  | 19 / 81 |  |
| `reservedFor` | reservedFor | VARCHAR(191) |  | 9 / 2 |  |
| `statusNote` | statusNote | TEXT |  | 3 / 0 |  |
| `statusAt` | statusAt | DATETIME(3) |  | 3 / 0 |  |

### `staff` → `staff`

Primary key: `id` VARCHAR(191). Records: 33 in store, 17 in live-copy. Also writes to: `staff_logins`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 33 / 17 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 33 / 17 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 33 / 17 |  |
| `employeeId` | employeeId | VARCHAR(191) | UQ | 33 / 17 | staff code, not an id |
| `name` | name | VARCHAR(191) |  | 33 / 17 |  |
| `staffType` | staffType | VARCHAR(191) |  | 33 / 17 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 33 / 17 |  |
| `designation` | designation | VARCHAR(191) |  | 33 / 17 |  |
| `role` | role | VARCHAR(191) |  | 33 / 17 |  |
| `specialization` | specialization | VARCHAR(191) |  | 33 / 17 |  |
| `consultationFee` | consultationFee | DECIMAL(14,2) |  | 33 / 17 | text or number in JSON; "" ⇄ NULL |
| `phone` | phone | VARCHAR(191) |  | 33 / 17 |  |
| `email` | email | VARCHAR(191) |  | 33 / 17 |  |
| `joiningDate` | joiningDate | DATE |  | 33 / 17 |  |
| `status` | status | VARCHAR(191) | IDX | 33 / 17 |  |
| `loginEmail` | staff_logins.loginEmail | VARCHAR(191) | UQ | 3 / 0 |  |
| `loginEnabled` | staff_logins.loginEnabled | VARCHAR(191) |  | 3 / 0 |  |
| `passwordSalt` | staff_logins.passwordSalt | VARCHAR(191) |  | 3 / 0 | secret: never returned by the API |
| `passwordHash` | staff_logins.passwordHash | VARCHAR(191) |  | 3 / 0 | secret: never returned by the API |
| `passwordSetAt` | staff_logins.passwordSetAt | DATETIME(3) |  | 3 / 0 |  |
| `registrationNo` | registrationNo | VARCHAR(191) |  | 29 / 17 |  |
| `hrEmployeeId` | hrEmployeeId | VARCHAR(191) | REF → hr_employees | 28 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | code only |  |

### `services` → `services`

Primary key: `id` VARCHAR(191). Records: 51 in store, 25 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 51 / 25 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 51 / 25 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 51 / 25 |  |
| `code` | code | VARCHAR(191) | UQ | 51 / 25 |  |
| `name` | name | VARCHAR(191) |  | 51 / 25 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 51 / 25 |  |
| `category` | category | VARCHAR(191) |  | 51 / 25 |  |
| `unit` | unit | VARCHAR(191) |  | 51 / 25 |  |
| `description` | description | TEXT |  | 4 / 25 |  |
| `status` | status | VARCHAR(191) | IDX | 51 / 25 |  |

### `tariffs` → `service_tariffs`

Primary key: `id` VARCHAR(191). Records: 13 in store, 75 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 13 / 75 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 13 / 75 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 13 / 75 |  |
| `serviceId` | serviceId | VARCHAR(191) | FK → services | 13 / 75 |  |
| `payerType` | payerType | VARCHAR(191) |  | 13 / 75 |  |
| `price` | price | DECIMAL(14,2) |  | 13 / 75 |  |
| `effectiveFrom` | effectiveFrom | DATE |  | 13 / 75 |  |
| `status` | status | VARCHAR(191) | IDX | 13 / 75 |  |

### `policies` → `policies`

Primary key: `id` VARCHAR(191). Records: 4 in store, 6 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 6 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 6 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 6 |  |
| `code` | code | VARCHAR(191) |  | 4 / 6 |  |
| `title` | title | VARCHAR(191) |  | 4 / 6 |  |
| `docType` | docType | VARCHAR(191) |  | 4 / 6 |  |
| `version` | version | VARCHAR(191) |  | 4 / 6 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 4 / 6 | "" ⇄ NULL |
| `ownerId` | ownerId | VARCHAR(191) | FK → staff | 4 / 6 |  |
| `effectiveDate` | effectiveDate | DATE |  | 4 / 6 | "" ⇄ NULL |
| `reviewDate` | reviewDate | DATE |  | 4 / 6 | "" ⇄ NULL |
| `status` | status | VARCHAR(191) | IDX | 4 / 6 |  |
| `content` | content | TEXT |  | 4 / 6 |  |

### `approvalRules` → `approval_rules`

Primary key: `id` VARCHAR(191). Records: 4 in store, 7 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 7 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 7 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 7 |  |
| `name` | name | VARCHAR(191) |  | 4 / 7 |  |
| `requestType` | requestType | VARCHAR(191) |  | 4 / 7 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 4 / 7 | "" ⇄ NULL |
| `minAmount` | minAmount | DECIMAL(14,2) |  | 4 / 7 |  |
| `approverRole` | approverRole | VARCHAR(191) |  | 4 / 7 |  |
| `slaHours` | slaHours | INT |  | 4 / 7 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 7 |  |

### `approvalRequests` → `approval_requests`

Primary key: `id` VARCHAR(191). Records: 4 in store, 4 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 4 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 4 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 4 |  |
| `requestNo` | requestNo | VARCHAR(191) |  | 4 / 4 |  |
| `title` | title | VARCHAR(191) |  | 4 / 4 |  |
| `requestType` | requestType | VARCHAR(191) |  | 4 / 4 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 4 / 4 |  |
| `requesterId` | requesterId | VARCHAR(191) | FK → staff | 4 / 4 |  |
| `amount` | amount | DECIMAL(14,2) |  | 4 / 4 |  |
| `details` | details | TEXT |  | 4 / 4 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 4 |  |
| `approverRole` | approverRole | VARCHAR(191) |  | 4 / 4 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 4 / 4 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 4 / 4 | "" ⇄ NULL |
| `remarks` | remarks | TEXT |  | 4 / 4 |  |
| `refCollection` | refCollection | VARCHAR(191) |  | 4 / 4 |  |
| `refId` | refId | VARCHAR(191) |  | 4 / 4 | polymorphic with refCollection; no FK |
| `slaHours` | slaHours | INT |  | code only |  |

### `receptionSettings` → `reception_settings`

Primary key: `id` VARCHAR(191). Records: 1 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 1 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 1 |  |
| `uhidPrefix` | uhidPrefix | VARCHAR(191) |  | 1 / 1 |  |
| `uhidDigits` | uhidDigits | INT |  | 1 / 1 |  |
| `mrnPrefix` | mrnPrefix | VARCHAR(191) |  | 1 / 1 |  |
| `mrnDigits` | mrnDigits | INT |  | 1 / 1 |  |
| `registrationFee` | registrationFee | DECIMAL(14,2) |  | 1 / 1 |  |

### `patients` → `patients`

Primary key: `id` VARCHAR(191). Records: 14 in store, 18 in live-copy. Also writes to: `patients_allergies`, `patients_own_meds`, `patients_stopped_meds`, `patients_immunizations`, `patients_health_issues`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 14 / 18 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 14 / 18 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 14 / 18 |  |
| `uhid` | uhid | VARCHAR(191) | UQ | 14 / 18 |  |
| `mrn` | mrn | VARCHAR(191) | UQ | 14 / 18 |  |
| `title` | title | VARCHAR(191) |  | 14 / 18 |  |
| `firstName` | firstName | VARCHAR(191) |  | 14 / 18 |  |
| `middleName` | middleName | VARCHAR(191) |  | 14 / 18 |  |
| `lastName` | lastName | VARCHAR(191) |  | 14 / 18 |  |
| `gender` | gender | VARCHAR(191) |  | 14 / 18 |  |
| `dob` | dob | DATE |  | 14 / 18 |  |
| `bloodGroup` | bloodGroup | VARCHAR(191) |  | 14 / 18 |  |
| `maritalStatus` | maritalStatus | VARCHAR(191) |  | 14 / 18 |  |
| `religion` | religion | VARCHAR(191) |  | 14 / 18 |  |
| `language` | language | VARCHAR(191) |  | 14 / 18 |  |
| `phone` | phone | VARCHAR(191) |  | 14 / 18 |  |
| `altPhone` | alternateMobile | VARCHAR(191) |  | 14 / 18 | reuses existing column |
| `email` | email | VARCHAR(191) |  | 14 / 18 |  |
| `address` | address | TEXT |  | 14 / 18 |  |
| `city` | city | VARCHAR(191) |  | 14 / 18 |  |
| `state` | state | VARCHAR(191) |  | 14 / 18 |  |
| `pincode` | pincode | VARCHAR(191) |  | 14 / 18 |  |
| `idProofType` | idProofType | VARCHAR(191) |  | 14 / 18 |  |
| `idProofNumber` | idProofNumber | VARCHAR(191) |  | 14 / 18 |  |
| `emergencyName` | emergencyContactName | VARCHAR(191) |  | 14 / 18 | reuses existing column |
| `emergencyRelation` | emergencyContactRel | VARCHAR(191) |  | 14 / 18 | reuses existing column |
| `emergencyPhone` | emergencyContactMobile | VARCHAR(191) |  | 14 / 18 | reuses existing column |
| `patientType` | patientType | VARCHAR(191) |  | 14 / 18 |  |
| `registrationType` | registrationType | VARCHAR(191) |  | 14 / 18 |  |
| `referredBy` | referredBy | VARCHAR(191) |  | 14 / 18 |  |
| `occupation` | occupation | VARCHAR(191) |  | 14 / 18 |  |
| `hasInsurance` | hasInsurance | VARCHAR(191) |  | 14 / 18 |  |
| `insuranceProvider` | insuranceProvider | VARCHAR(191) |  | 14 / 18 |  |
| `policyNumber` | policyNumber | VARCHAR(191) |  | 14 / 18 |  |
| `policyValidTill` | policyValidTill | DATE |  | 14 / 18 | "" ⇄ NULL |
| `isVip` | isVip | VARCHAR(191) |  | 14 / 18 |  |
| `status` | status | VARCHAR(191) | IDX | 14 / 18 |  |
| `notes` | notes | TEXT |  | 14 / 18 |  |
| `registeredAt` | registeredAt | DATETIME(3) |  | 14 / 18 |  |
| `allergies` | patients_allergies.(one row per element) |  |  | 2 / 0 | seq = array position |
| `allergies[].id` | patients_allergies.id | VARCHAR(191) |  | 2 / 0 |  |
| `allergies[].type` | patients_allergies.type | VARCHAR(191) |  | 2 / 0 |  |
| `allergies[].name` | patients_allergies.name | VARCHAR(191) |  | 2 / 0 |  |
| `allergies[].reaction` | patients_allergies.reaction | VARCHAR(191) |  | 2 / 0 |  |
| `allergies[].severity` | patients_allergies.severity | VARCHAR(191) |  | 2 / 0 |  |
| `allergies[].since` | patients_allergies.since | DATE |  | 2 / 0 | "" ⇄ NULL |
| `ownMeds` | patients_own_meds.(one row per element) |  |  | 1 / 0 | seq = array position |
| `ownMeds[].medicine` | patients_own_meds.medicine | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].dosage` | patients_own_meds.dosage | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].frequency` | patients_own_meds.frequency | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].food` | patients_own_meds.food | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].route` | patients_own_meds.route | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].start` | patients_own_meds.start | DATE |  | 1 / 0 |  |
| `ownMeds[].end` | patients_own_meds.end | VARCHAR(191) |  | 1 / 0 |  |
| `ownMeds[].id` | patients_own_meds.id | VARCHAR(191) |  | 1 / 0 |  |
| `educationLevel` | education | VARCHAR(191) |  | 10 / 4 | reuses existing column |
| `nationality` | nationality | VARCHAR(191) |  | 10 / 4 |  |
| `fileRequired` | fileRequired | VARCHAR(191) |  | 10 / 4 |  |
| `newBorn` | newBorn | VARCHAR(191) |  | 10 / 4 |  |
| `suburb` | suburb | VARCHAR(191) |  | 10 / 4 |  |
| `country` | country | VARCHAR(191) |  | 10 / 4 |  |
| `postalDifferent` | postalDifferent | VARCHAR(191) |  | 10 / 4 |  |
| `postalAddress` | postalAddress | TEXT |  | 10 / 4 |  |
| `kinSame` | kinSame | VARCHAR(191) |  | 10 / 4 |  |
| `kinAddress` | kinAddress | TEXT |  | 10 / 4 |  |
| `kinSuburb` | kinSuburb | VARCHAR(191) |  | 10 / 4 |  |
| `kinCity` | kinCity | VARCHAR(191) |  | 10 / 4 |  |
| `kinCountry` | kinCountry | VARCHAR(191) |  | 10 / 4 |  |
| `kinCode` | kinCode | VARCHAR(191) |  | 10 / 4 |  |
| `payer` | payer | VARCHAR(191) |  | 10 / 4 |  |
| `tpaName` | tpaName | VARCHAR(191) |  | 10 / 4 |  |
| `branchId` | branchId | VARCHAR(191) | FK → branches | 10 / 4 |  |
| `photo` | photoFileId | CHAR(36) | FK → stored_files | 10 / 4 | content moves to stored_files.content (LONGBLOB) |
| `address2` | address2 | VARCHAR(191) |  | 10 / 4 |  |
| `registeredBy` | registeredBy | VARCHAR(191) |  | 10 / 4 |  |
| `stoppedMeds` | patients_stopped_meds.entryKey | VARCHAR(191) | PK | code only | one row per object key |
| `stoppedMeds.<key>` | patients_stopped_meds.value | VARCHAR(191) |  | code only |  |
| `immunizations` | patients_immunizations.(one row per element) |  |  | code only | seq = array position |
| `immunizations[].id` | patients_immunizations.id | VARCHAR(191) |  | code only |  |
| `immunizations[].vaccine` | patients_immunizations.vaccine | VARCHAR(191) |  | code only |  |
| `healthIssues` | patients_health_issues.(one row per element) |  |  | code only | seq = array position |
| `healthIssues[].id` | patients_health_issues.id | VARCHAR(191) |  | code only |  |
| `healthIssues[].issue` | patients_health_issues.issue | VARCHAR(191) |  | code only |  |
| `healthIssues[].status` | patients_health_issues.status | VARCHAR(191) |  | code only |  |
| `medicalHistory` | (flattened: medicalHistory_*) |  |  | code only | NULL columns when the object is absent |
| `medicalHistory.past` | medicalHistory_past | VARCHAR(191) |  | code only |  |
| `medicalHistory.surgical` | medicalHistory_surgical | VARCHAR(191) |  | code only |  |
| `medicalHistory.family` | medicalHistory_family | VARCHAR(191) |  | code only |  |
| `medicalHistory.savedAt` | medicalHistory_savedAt | DATETIME(3) |  | code only |  |
| `socialHistory` | (flattened: socialHistory_*) |  |  | code only | NULL columns when the object is absent |
| `socialHistory.smoking` | socialHistory_smoking | VARCHAR(191) |  | code only |  |
| `socialHistory.alcohol` | socialHistory_alcohol | VARCHAR(191) |  | code only |  |
| `socialHistory.tobacco` | socialHistory_tobacco | VARCHAR(191) |  | code only |  |
| `socialHistory.exercise` | socialHistory_exercise | VARCHAR(191) |  | code only |  |
| `socialHistory.notes` | socialHistory_notes | TEXT |  | code only |  |
| `socialHistory.savedAt` | socialHistory_savedAt | DATETIME(3) |  | code only |  |

### `enquiries` → `enquiries`

Primary key: `id` VARCHAR(191). Records: 4 in store, 5 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 5 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 5 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 5 |  |
| `name` | name | VARCHAR(191) |  | 4 / 5 |  |
| `phone` | phone | VARCHAR(191) |  | 4 / 5 |  |
| `enquiryType` | enquiryType | VARCHAR(191) |  | 4 / 5 |  |
| `source` | source | VARCHAR(191) |  | 4 / 5 |  |
| `message` | message | TEXT |  | 4 / 5 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 5 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 4 / 5 | "" ⇄ NULL |
| `handledBy` | handledBy | VARCHAR(191) |  | 4 / 5 |  |

### `doctorSchedules` → `doctor_schedules`

Primary key: `id` VARCHAR(191). Records: 4 in store, 88 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 88 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 88 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 88 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 4 / 88 |  |
| `weekday` | weekday | VARCHAR(191) |  | 4 / 88 |  |
| `startTime` | startTime | CHAR(5) |  | 4 / 88 |  |
| `endTime` | endTime | CHAR(5) |  | 4 / 88 |  |
| `slotMinutes` | slotMinutes | INT |  | 4 / 88 |  |
| `maxPatients` | maxPatients | VARCHAR(191) |  | 4 / 88 |  |
| `room` | room | VARCHAR(191) |  | 4 / 88 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 88 |  |

### `doctorLeaves` → `doctor_leaves`

Primary key: `id` VARCHAR(191). Records: 1 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 1 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 1 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 1 / 1 |  |
| `fromDate` | fromDate | DATE |  | 1 / 1 |  |
| `toDate` | toDate | DATE |  | 1 / 1 |  |
| `reason` | reason | TEXT |  | 1 / 1 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 1 |  |

### `appointments` → `appointments`

Primary key: `id` VARCHAR(191). Records: 26 in store, 18 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 26 / 18 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 26 / 18 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 26 / 18 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 26 / 18 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 26 / 18 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 26 / 18 |  |
| `date` | date | DATE | IDX | 26 / 18 |  |
| `time` | time | CHAR(5) |  | 26 / 18 |  |
| `visitType` | visitType | VARCHAR(191) |  | 26 / 18 |  |
| `source` | source | VARCHAR(191) |  | 26 / 18 |  |
| `status` | status | VARCHAR(191) | IDX | 26 / 18 |  |
| `tokenNo` | tokenNumber | INT |  | 26 / 18 | reuses existing column |
| `reason` | reason | TEXT |  | 26 / 18 |  |
| `fee` | fee | DECIMAL(14,2) |  | 26 / 18 |  |
| `bookedAt` | bookedAt | DATETIME(3) |  | 26 / 18 |  |
| `checkedInAt` | checkedInAt | DATETIME(3) |  | 26 / 18 | "" ⇄ NULL |
| `calledAt` | calledAt | DATETIME(3) |  | 26 / 18 | "" ⇄ NULL |
| `completedAt` | completedAt | DATETIME(3) |  | 26 / 18 | "" ⇄ NULL |
| `followUpDate` | followUpDate | DATE |  | 26 / 18 | "" ⇄ NULL |
| `skipped` | skipped | INT |  | 26 / 18 |  |
| `notes` | notes | TEXT |  | 26 / 18 |  |
| `visitNo` | visitNo | INT |  | 17 / 5 |  |
| `plannedEncNo` | plannedEncNo | VARCHAR(191) |  | 7 / 2 |  |
| `nurseAckAt` | nurseAckAt | DATETIME(3) |  | code only |  |
| `nurseAckBy` | nurseAckBy | VARCHAR(191) |  | code only |  |

### `admissions` → `admissions`

Primary key: `id` VARCHAR(191). Records: 10 in store, 8 in live-copy. Also writes to: `admissions_clearances`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 10 / 8 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 10 / 8 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 10 / 8 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 10 / 8 |  |
| `bedId` | bedId | VARCHAR(191) | FK → beds | 10 / 8 |  |
| `bedNumber` | bedNumber | VARCHAR(191) |  | 10 / 8 |  |
| `wardName` | wardName | VARCHAR(191) |  | 10 / 8 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 10 / 8 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 10 / 8 |  |
| `admissionType` | admissionType | VARCHAR(191) |  | 10 / 8 |  |
| `diagnosis` | diagnosis | TEXT |  | 10 / 8 |  |
| `admittedAt` | admittedAt | DATETIME(3) |  | 10 / 8 |  |
| `status` | status | VARCHAR(191) | IDX | 10 / 8 |  |
| `dischargedAt` | dischargedAt | DATETIME(3) |  | 10 / 8 | "" ⇄ NULL |
| `notes` | notes | TEXT |  | 10 / 8 |  |
| `dischargeDraft` | (flattened: dischargeDraft_*) |  |  | 1 / 0 | NULL columns when the object is absent |
| `dischargeDraft.dischargeType` | dischargeDraft_dischargeType | VARCHAR(191) |  | 1 / 0 |  |
| `dischargeDraft.condition` | dischargeDraft_condition | VARCHAR(191) |  | 1 / 0 |  |
| `dischargeDraft.diagnosis` | dischargeDraft_diagnosis | TEXT |  | 1 / 0 |  |
| `dischargeDraft.treatmentSummary` | dischargeDraft_treatmentSummary | TEXT |  | 1 / 0 |  |
| `dischargeDraft.summary` | dischargeDraft_summary | TEXT |  | 1 / 0 |  |
| `dischargeDraft.instructions` | dischargeDraft_instructions | TEXT |  | 1 / 0 |  |
| `dischargeDraft.followUpDate` | dischargeDraft_followUpDate | DATE |  | 1 / 0 |  |
| `dischargeDraft.finalBill` | dischargeDraft_finalBill | VARCHAR(191) |  | 1 / 0 |  |
| `dischargeDraft.billStatus` | dischargeDraft_billStatus | VARCHAR(191) |  | 1 / 0 |  |
| `dischargeDraft.billNote` | dischargeDraft_billNote | TEXT |  | 1 / 0 |  |
| `clearances` | admissions_clearances.entryKey | VARCHAR(191) | PK | 1 / 0 | one row per object key |
| `clearances.<key>.by` | admissions_clearances.by | VARCHAR(191) |  | code only |  |
| `clearances.<key>.at` | admissions_clearances.at | DATETIME(3) |  | code only |  |
| `clearances.<key>.note` | admissions_clearances.note | TEXT |  | code only |  |
| `admissionNo` | admissionNo | VARCHAR(191) | UQ | 6 / 2 |  |
| `initialBedId` | initialBedId | VARCHAR(191) | FK → beds | 6 / 2 |  |
| `bedCategory` | bedCategory | VARCHAR(191) |  | 6 / 2 |  |
| `billingCategory` | billingCategory | VARCHAR(191) |  | 6 / 2 |  |
| `payer` | payer | VARCHAR(191) |  | 6 / 2 |  |
| `activeStatus` | activeStatus | VARCHAR(191) |  | 6 / 2 |  |
| `kinName` | kinName | VARCHAR(191) |  | 6 / 2 |  |
| `kinRelation` | kinRelation | VARCHAR(191) |  | 6 / 2 |  |
| `kinMobile` | kinMobile | VARCHAR(191) |  | 6 / 2 |  |
| `kinAddress` | kinAddress | TEXT |  | 6 / 2 |  |
| `kinSuburb` | kinSuburb | VARCHAR(191) |  | 6 / 2 |  |
| `kinPostalCode` | kinPostalCode | VARCHAR(191) |  | 6 / 2 |  |
| `kinCity` | kinCity | VARCHAR(191) |  | 6 / 2 |  |
| `admittedBy` | admittedBy | VARCHAR(191) |  | 6 / 2 |  |
| `dischargedBy` | dischargedBy | VARCHAR(191) |  | code only |  |

### `patientDocuments` → `patient_documents`

Primary key: `id` VARCHAR(191). Records: 16 in store, 7 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 16 / 7 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 16 / 7 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 16 / 7 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 16 / 7 |  |
| `docType` | documentType | VARCHAR(191) |  | 16 / 7 | reuses existing column |
| `title` | title | VARCHAR(191) |  | 16 / 7 |  |
| `fileName` | fileName | VARCHAR(191) |  | 16 / 7 |  |
| `fileSize` | fileSize | INT |  | 16 / 7 |  |
| `notes` | notes | TEXT |  | 16 / 7 |  |
| `verified` | verified | VARCHAR(191) |  | 16 / 7 | reuses existing column |
| `fileData` | fileId | CHAR(36) | FK → stored_files | 13 / 4 | content moves to stored_files.content (LONGBLOB) |
| `fileType` | fileType | VARCHAR(191) |  | 13 / 4 |  |
| `prescriptionId` | prescriptionId | VARCHAR(191) | FK → prescriptions | 5 / 0 |  |
| `encounterId` | encounterId | VARCHAR(191) | FK → encounters | 1 / 0 |  |
| `visitReport` | visitReport | TINYINT(1) |  | 1 / 0 |  |

### `transfers` → `patient_transfers`

Primary key: `id` VARCHAR(191). Records: 6 in store, 0 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(36) | PK | 6 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 6 / 0 |  |
| `patientId` | patientId | VARCHAR(36) | FK → patients | 6 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 6 / 0 |  |
| `transferType` | transferType | VARCHAR(191) |  | 6 / 0 |  |
| `fromText` | fromText | TEXT |  | 6 / 0 |  |
| `toText` | toText | TEXT |  | 6 / 0 |  |
| `reason` | reason | TEXT |  | 6 / 0 |  |
| `transferDate` | transferDate | DATE |  | 6 / 0 |  |
| `transferTime` | transferTime | CHAR(5) |  | 6 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 6 / 0 |  |
| `fromBedId` | fromBedId | VARCHAR(191) | FK → beds | 6 / 0 |  |
| `toBedId` | toBedId | VARCHAR(191) | FK → beds | 6 / 0 |  |
| `fromWard` | fromWard | VARCHAR(191) |  | 6 / 0 | reuses existing column |
| `toWard` | toWard | VARCHAR(191) |  | 6 / 0 |  |
| `fromCategory` | fromCategory | VARCHAR(191) |  | 6 / 0 |  |
| `toCategory` | toCategory | VARCHAR(191) |  | 6 / 0 |  |
| `billingFrom` | billingFrom | VARCHAR(191) |  | 6 / 0 |  |
| `billingTo` | billingTo | VARCHAR(191) |  | 6 / 0 |  |
| `by` | by | VARCHAR(191) |  | 6 / 0 |  |

### `dischargeRegs` → `discharge_records`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `discharge_records_clearances`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 1 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 1 / 0 |  |
| `dischargeType` | dischargeType | VARCHAR(191) |  | 1 / 0 |  |
| `dischargeDate` | dischargeDate | DATE |  | 1 / 0 |  |
| `dischargeTime` | dischargeTime | CHAR(5) |  | 1 / 0 |  |
| `condition` | condition | VARCHAR(191) |  | 1 / 0 |  |
| `billStatus` | billStatus | VARCHAR(191) |  | 1 / 0 |  |
| `summaryNote` | summaryNote | TEXT |  | 1 / 0 |  |
| `followUpDate` | followUpDate | DATE |  | 1 / 0 |  |
| `bedNumber` | bedNumber | VARCHAR(191) |  | 1 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | code only |  |
| `diagnosis` | diagnosis | TEXT |  | code only |  |
| `treatmentSummary` | treatmentSummary | TEXT |  | code only |  |
| `instructions` | instructions | TEXT |  | code only |  |
| `finalBill` | finalBill | VARCHAR(191) |  | code only |  |
| `billNote` | billNote | TEXT |  | code only |  |
| `roomCharges` | roomCharges | DECIMAL(14,2) |  | code only |  |
| `stayDays` | stayDays | INT |  | code only |  |
| `clearances` | discharge_records_clearances.entryKey | VARCHAR(191) | PK | code only | one row per object key |
| `clearances.<key>.by` | discharge_records_clearances.by | VARCHAR(191) |  | code only |  |
| `clearances.<key>.at` | discharge_records_clearances.at | DATETIME(3) |  | code only |  |
| `clearances.<key>.note` | discharge_records_clearances.note | TEXT |  | code only |  |
| `wardName` | wardName | VARCHAR(191) |  | code only |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | code only |  |
| `by` | by | VARCHAR(191) |  | code only |  |

### `feedback` → `patient_feedback`

Primary key: `id` VARCHAR(191). Records: 2 in store, 2 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 2 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 2 / 2 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 2 / 2 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | FK → appointments | 2 / 2 |  |
| `rating` | rating | DECIMAL(10,2) |  | 2 / 2 |  |
| `category` | category | VARCHAR(191) |  | 2 / 2 |  |
| `comments` | comments | TEXT |  | 2 / 2 |  |
| `followUp` | followUp | VARCHAR(191) |  | 2 / 2 |  |

### `prescriptions` → `prescriptions`

Primary key: `id` VARCHAR(191). Records: 14 in store, 2 in live-copy. Also writes to: `prescription_items`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 14 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 14 / 2 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 14 / 2 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 14 / 2 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 14 / 2 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | FK → appointments | 14 / 2 | "" ⇄ NULL |
| `diagnosis` | diagnosis | TEXT |  | 14 / 2 |  |
| `advice` | advice | TEXT |  | 13 / 2 |  |
| `status` | status | VARCHAR(191) | IDX | 14 / 2 |  |
| `items` | prescription_items.(one row per element) |  |  | 14 / 2 | seq = array position |
| `items[].medicine` | prescription_items.medicine | VARCHAR(191) |  | 22 / 3 |  |
| `items[].dosage` | prescription_items.dosage | VARCHAR(191) |  | 22 / 3 |  |
| `items[].frequency` | prescription_items.frequency | VARCHAR(191) |  | 22 / 3 |  |
| `items[].duration` | prescription_items.duration | VARCHAR(191) |  | 22 / 3 |  |
| `items[].notes` | prescription_items.notes | TEXT |  | 22 / 3 |  |
| `items[].generic` | prescription_items.generic | VARCHAR(191) |  | 19 / 0 |  |
| `items[].strength` | prescription_items.strength | VARCHAR(191) |  | 19 / 0 |  |
| `items[].route` | prescription_items.route | VARCHAR(191) |  | 19 / 3 |  |
| `items[].quantity` | prescription_items.quantity | DECIMAL(10,2) |  | 19 / 3 | text or number in JSON; "" ⇄ NULL |
| `items[].food` | prescription_items.food | VARCHAR(191) |  | 19 / 3 |  |
| `items[].refills` | prescription_items.refills | VARCHAR(191) |  | 19 / 0 |  |
| `issuedAt` | prescriptionDate | DATETIME(3) |  | 11 / 2 | reuses existing column |
| `encounterId` | encounterId | VARCHAR(191) | FK → encounters | 12 / 0 | "" ⇄ NULL |
| `investigationAdvice` | investigationAdvice | TEXT |  | 8 / 0 |  |
| `followUpDate` | followUpDate | DATE |  | 8 / 0 | "" ⇄ NULL |
| `rxNo` | rxNo | VARCHAR(191) |  | 12 / 2 |  |
| `approvedAt` | approvedAt | DATETIME(3) |  | 9 / 2 |  |
| `signedBy` | signedBy | VARCHAR(191) |  | 9 / 0 |  |
| `registrationNo` | registrationNo | VARCHAR(191) |  | 9 / 0 |  |
| `verificationCode` | verificationCode | VARCHAR(191) |  | 5 / 0 |  |
| `pdfData` | pdfFileId | CHAR(36) | FK → stored_files | 9 / 0 | content moves to stored_files.content (LONGBLOB) |
| `pdfFileName` | pdfFileName | VARCHAR(191) |  | 5 / 0 |  |
| `pdfSize` | pdfSize | INT |  | 5 / 0 |  |
| `pdfGeneratedAt` | pdfGeneratedAt | DATETIME(3) |  | 9 / 0 |  |
| `notes` | notes | TEXT |  | 4 / 0 |  |
| `writtenOn` | writtenOn | DATE |  | 4 / 0 |  |
| `manual` | manual | TINYINT(1) |  | 4 / 0 |  |
| `enteredBy` | enteredBy | VARCHAR(191) |  | 4 / 0 |  |
| `enteredByRole` | enteredByRole | VARCHAR(191) |  | 1 / 0 |  |
| `source` | source | VARCHAR(191) |  | 4 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 3 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 3 / 0 |  |
| `ipd` | ipd | TINYINT(1) |  | 3 / 0 |  |
| `cancelReason` | cancelReason | TEXT |  | 1 / 0 |  |
| `cancelledAt` | cancelledAt | DATETIME(3) |  | 1 / 0 |  |

### `diagnosticOrders` → `diagnostic_orders`

Primary key: `id` VARCHAR(191). Records: 12 in store, 10 in live-copy. Also writes to: `diagnostic_orders_result_rows`, `diagnostic_orders_sample_rejections`, `record_logs`, `diagnostic_orders_prep_checks`, `diagnostic_orders_prep_values`, `diagnostic_orders_tracings`, `diagnostic_orders_critical_calls`, `diagnostic_orders_amendments`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 12 / 10 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 12 / 10 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 12 / 10 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 12 / 10 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 12 / 10 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | FK → appointments | 11 / 10 | "" ⇄ NULL |
| `category` | category | VARCHAR(191) |  | 12 / 10 |  |
| `testName` | testName | VARCHAR(191) |  | 12 / 10 |  |
| `priority` | priority | VARCHAR(191) |  | 12 / 10 |  |
| `status` | status | VARCHAR(191) | IDX | 12 / 10 |  |
| `notes` | notes | TEXT |  | 12 / 10 |  |
| `result` | result | TEXT |  | 12 / 10 |  |
| `fileName` | fileName | VARCHAR(191) |  | 12 / 10 |  |
| `fileSize` | fileSize | INT |  | 12 / 10 |  |
| `fileData` | fileId | CHAR(36) | FK → stored_files | 12 / 10 | content moves to stored_files.content (LONGBLOB) |
| `orderedAt` | orderedAt | DATETIME(3) |  | 12 / 10 |  |
| `completedAt` | completedAt | DATETIME(3) |  | 12 / 10 | "" ⇄ NULL |
| `reviewedAt` | reviewedAt | DATETIME(3) |  | 10 / 6 | "" ⇄ NULL |
| `reviewedBy` | reviewedBy | VARCHAR(191) |  | 2 / 0 |  |
| `reportDispatchedAt` | reportDispatchedAt | DATETIME(3) |  | 8 / 3 |  |
| `reportDispatchedBy` | reportDispatchedBy | VARCHAR(191) |  | 8 / 3 |  |
| `requestNo` | requestNo | VARCHAR(191) |  | 5 / 5 |  |
| `encounterId` | encounterId | VARCHAR(191) | FK → encounters | 5 / 5 | "" ⇄ NULL |
| `clinicalHistory` | clinicalHistory | TEXT |  | 5 / 5 |  |
| `provisionalDiagnosis` | provisionalDiagnosis | TEXT |  | 5 / 5 |  |
| `relevantMedication` | relevantMedication | VARCHAR(191) |  | 5 / 5 |  |
| `requestedFor` | requestedFor | DATE |  | 5 / 5 |  |
| `collectionPoint` | collectionPoint | VARCHAR(191) |  | 5 / 5 |  |
| `specimen` | specimen | VARCHAR(191) |  | 5 / 5 |  |
| `fasting` | fasting | VARCHAR(191) |  | 5 / 5 |  |
| `bodyPart` | bodyPart | VARCHAR(191) |  | 5 / 5 |  |
| `laterality` | laterality | VARCHAR(191) |  | 5 / 5 |  |
| `contrast` | contrast | VARCHAR(191) |  | 5 / 5 |  |
| `pregnant` | pregnant | VARCHAR(191) |  | 5 / 5 |  |
| `allergy` | allergy | VARCHAR(191) |  | 5 / 5 |  |
| `implants` | implants | VARCHAR(191) |  | 5 / 5 |  |
| `abnormal` | abnormal | TINYINT(1) |  | 9 / 6 |  |
| `sampleId` | sampleId | VARCHAR(191) |  | 2 / 2 | holds sampleNo, not an id; checked against lab_samples.sampleNo |
| `collectedAt` | collectedAt | DATETIME(3) |  | 2 / 2 |  |
| `collectedBy` | collectedBy | VARCHAR(191) |  | 2 / 2 |  |
| `dispatchedToLabAt` | dispatchedToLabAt | DATETIME(3) |  | 2 / 0 |  |
| `dispatchedToLabBy` | dispatchedToLabBy | VARCHAR(191) |  | 2 / 0 |  |
| `processingAt` | processingAt | DATETIME(3) |  | 7 / 3 |  |
| `processedBy` | processedBy | VARCHAR(191) |  | 7 / 3 |  |
| `instrument` | instrument | VARCHAR(191) |  | 2 / 1 |  |
| `processingRemarks` | processingRemarks | TEXT |  | 2 / 1 |  |
| `resultRows` | diagnostic_orders_result_rows.(one row per element) |  |  | 2 / 0 | seq = array position |
| `resultRows[].name` | diagnostic_orders_result_rows.name | VARCHAR(191) |  | 7 / 0 |  |
| `resultRows[].method` | diagnostic_orders_result_rows.method | VARCHAR(191) |  | 7 / 0 |  |
| `resultRows[].result` | diagnostic_orders_result_rows.result | TEXT |  | 7 / 0 |  |
| `resultRows[].range` | diagnostic_orders_result_rows.range | VARCHAR(191) |  | 7 / 0 |  |
| `resultRows[].unit` | diagnostic_orders_result_rows.unit | VARCHAR(191) |  | 7 / 0 |  |
| `resultRows[].abnormal` | diagnostic_orders_result_rows.abnormal | TINYINT(1) |  | 7 / 0 |  |
| `resultEnteredAt` | resultEnteredAt | DATETIME(3) |  | 7 / 2 |  |
| `resultEnteredBy` | resultEnteredBy | VARCHAR(191) |  | 7 / 2 |  |
| `labDoctor` | labDoctor | VARCHAR(191) |  | 2 / 0 |  |
| `technician` | technician | VARCHAR(191) |  | 2 / 0 |  |
| `verifiedAt` | verifiedAt | DATETIME(3) |  | 7 / 2 |  |
| `verifiedBy` | verifiedBy | VARCHAR(191) |  | 7 / 2 |  |
| `finalizedAt` | finalizedAt | DATETIME(3) |  | 7 / 2 |  |
| `finalizedBy` | finalizedBy | VARCHAR(191) |  | 7 / 2 |  |
| `finalFileName` | finalFileName | VARCHAR(191) |  | 6 / 2 |  |
| `finalFileSize` | finalFileSize | INT |  | 6 / 2 |  |
| `finalFileData` | finalFileId | CHAR(36) | FK → stored_files | 6 / 2 | content moves to stored_files.content (LONGBLOB) |
| `reportedBy` | reportedBy | VARCHAR(191) |  | 7 / 2 |  |
| `acknowledgedAt` | acknowledgedAt | DATETIME(3) |  | 6 / 5 |  |
| `acknowledgedBy` | acknowledgedBy | VARCHAR(191) |  | 6 / 5 |  |
| `reportPrintedAt` | reportPrintedAt | DATETIME(3) |  | 1 / 0 |  |
| `reportPrintedBy` | reportPrintedBy | VARCHAR(191) |  | 1 / 0 |  |
| `wardBed` | wardBed | VARCHAR(191) |  | 3 / 1 |  |
| `patientContact` | patientContact | VARCHAR(191) |  | 3 / 1 |  |
| `requiredByTime` | requiredByTime | VARCHAR(191) |  | 3 / 1 |  |
| `knownAllergies` | knownAllergies | VARCHAR(191) |  | 3 / 1 |  |
| `icdCode` | icdCode | VARCHAR(191) |  | 3 / 1 |  |
| `numImages` | numImages | VARCHAR(191) |  | 3 / 1 |  |
| `machineRoom` | machineRoom | VARCHAR(191) |  | 3 / 1 |  |
| `positioningNotes` | positioningNotes | TEXT |  | 3 / 1 |  |
| `scheduledAt` | scheduledAt | DATETIME(3) |  | 5 / 3 |  |
| `collectionMode` | collectionMode | VARCHAR(191) |  | 5 / 2 |  |
| `homePhone` | homePhone | VARCHAR(191) |  | 5 / 2 |  |
| `schedulerNotes` | schedulerNotes | TEXT |  | 2 / 1 |  |
| `reportSimple` | reportSimple | TINYINT(1) |  | 5 / 2 |  |
| `orderSource` | orderSource | VARCHAR(191) |  | 0 / 4 |  |
| `orderedBy` | orderedBy | VARCHAR(191) |  | 0 / 4 |  |
| `externalReferrer` | externalReferrer | VARCHAR(191) |  | 0 / 4 |  |
| `ackRemarks` | ackRemarks | TEXT |  | 0 / 3 |  |
| `modality` | modality | VARCHAR(191) |  | 0 / 1 |  |
| `contrastGiven` | contrastGiven | VARCHAR(191) |  | 0 / 1 |  |
| `contrastAgent` | contrastAgent | VARCHAR(191) |  | 0 / 1 |  |
| `imagesCount` | imagesCount | VARCHAR(191) |  | 0 / 1 |  |
| `pregnancyCheck` | pregnancyCheck | VARCHAR(191) |  | 0 / 1 |  |
| `radiationDose` | radiationDose | VARCHAR(191) |  | 0 / 1 |  |
| `safetyChecked` | safetyChecked | TINYINT(1) |  | 0 / 1 |  |
| `fastingConfirmed` | fastingConfirmed | VARCHAR(191) |  | 0 / 2 |  |
| `collectionRemarks` | collectionRemarks | TEXT |  | 0 / 2 |  |
| `container` | container | VARCHAR(191) |  | 0 / 2 |  |
| `recollectionDue` | recollectionDue | TINYINT(1) |  | 0 / 2 |  |
| `cancelReason` | cancelReason | TEXT |  | code only |  |
| `cancelledAt` | cancelledAt | DATETIME(3) |  | code only |  |
| `dispatchedVia` | dispatchedVia | VARCHAR(191) |  | code only |  |
| `dispatchRemarks` | dispatchRemarks | TEXT |  | code only |  |
| `radAbnormal` | radAbnormal | VARCHAR(191) |  | code only |  |
| `criticalFinding` | criticalFinding | VARCHAR(191) |  | code only |  |
| `sampleRejections` | diagnostic_orders_sample_rejections.(one row per element) |  |  | code only | seq = array position |
| `sampleRejections[].<entry>` | diagnostic_orders_sample_rejections.at, by, detail | JSON |  | code only | snapshot of the earlier values; not present in data today |
| `roomId` | roomId | VARCHAR(191) | FK → rad_rooms | code only |  |
| `roomName` | roomName | VARCHAR(191) |  | code only |  |
| `protocolId` | protocolId | VARCHAR(191) | FK → rad_protocols | code only |  |
| `protocolName` | protocolName | VARCHAR(191) |  | code only |  |
| `slotMinutes` | slotMinutes | INT |  | code only |  |
| `scheduledBy` | scheduledBy | VARCHAR(191) |  | code only |  |
| `scheduleLog` | record_logs.(one row per entry) |  |  | code only | listName = 'scheduleLog' |
| `scheduleLog[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `scheduleLog[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `scheduleLog[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `scheduleLog[].slot` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `scheduleLog[].room` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `scheduleLog[].reason` | record_logs.note | TEXT |  | code only |  |
| `noShowAt` | noShowAt | DATETIME(3) |  | code only |  |
| `noShowBy` | noShowBy | VARCHAR(191) |  | code only |  |
| `arrivedAt` | arrivedAt | DATETIME(3) |  | code only |  |
| `arrivedBy` | arrivedBy | VARCHAR(191) |  | code only |  |
| `prepDoneAt` | prepDoneAt | DATETIME(3) |  | code only |  |
| `prepBy` | prepBy | VARCHAR(191) |  | code only |  |
| `prepChecks` | diagnostic_orders_prep_checks.entryKey | VARCHAR(191) | PK | code only | one row per object key |
| `prepChecks.<key>` | diagnostic_orders_prep_checks.value | TINYINT(1) |  | code only |  |
| `prepValues` | diagnostic_orders_prep_values.entryKey | VARCHAR(191) | PK | code only | one row per object key |
| `prepValues.<key>` | diagnostic_orders_prep_values.value | TEXT |  | code only |  |
| `prepNotes` | prepNotes | TEXT |  | code only |  |
| `aeTitle` | aeTitle | VARCHAR(191) |  | code only |  |
| `views` | views | VARCHAR(191) |  | code only |  |
| `doseValue` | doseValue | VARCHAR(191) |  | code only |  |
| `doseUnit` | doseUnit | VARCHAR(191) |  | code only |  |
| `doseAboveDrl` | doseAboveDrl | TINYINT(1) |  | code only |  |
| `tracings` | diagnostic_orders_tracings.(one row per element) |  |  | code only | seq = array position |
| `tracings[].id` | diagnostic_orders_tracings.id | VARCHAR(191) |  | code only |  |
| `tracings[].kind` | diagnostic_orders_tracings.kind | VARCHAR(191) |  | code only |  |
| `tracings[].name` | diagnostic_orders_tracings.name | VARCHAR(191) |  | code only |  |
| `tracings[].type` | diagnostic_orders_tracings.type | VARCHAR(191) |  | code only |  |
| `tracings[].size` | diagnostic_orders_tracings.size | INT |  | code only |  |
| `tracings[].data` | diagnostic_orders_tracings.fileId | CHAR(36) | FK → stored_files | code only | content moves to stored_files.content (LONGBLOB) |
| `tracings[].note` | diagnostic_orders_tracings.note | TEXT |  | code only |  |
| `tracings[].at` | diagnostic_orders_tracings.at | DATETIME(3) |  | code only |  |
| `tracings[].by` | diagnostic_orders_tracings.by | VARCHAR(191) |  | code only |  |
| `tracingLog` | record_logs.(one row per entry) |  |  | code only | listName = 'tracingLog' |
| `tracingLog[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `tracingLog[].name` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `tracingLog[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `tracingLog[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `tracingLog[].reason` | record_logs.note | TEXT |  | code only |  |
| `criticalCalls` | diagnostic_orders_critical_calls.(one row per element) |  |  | code only | seq = array position |
| `criticalCalls[].at` | diagnostic_orders_critical_calls.at | DATETIME(3) |  | code only |  |
| `criticalCalls[].version` | diagnostic_orders_critical_calls.version | INT |  | code only |  |
| `criticalCalls[].by` | diagnostic_orders_critical_calls.by | VARCHAR(191) |  | code only |  |
| `criticalCalls[].to` | diagnostic_orders_critical_calls.to | VARCHAR(191) |  | code only |  |
| `criticalCalls[].mode` | diagnostic_orders_critical_calls.mode | VARCHAR(191) |  | code only |  |
| `criticalCalls[].readBack` | diagnostic_orders_critical_calls.readBack | TINYINT(1) |  | code only |  |
| `criticalCalls[].note` | diagnostic_orders_critical_calls.note | TEXT |  | code only |  |
| `criticalCalls[].values` | diagnostic_orders_critical_calls.values | TEXT |  | code only |  |
| `autoVerified` | autoVerified | TINYINT(1) |  | code only |  |
| `verifiedSignatureId` | verifiedSignatureId | VARCHAR(191) | FK → report_signatures | code only |  |
| `signatureId` | signatureId | VARCHAR(191) | FK → report_signatures | code only |  |
| `signedBy` | signedBy | VARCHAR(191) |  | code only |  |
| `signedAt` | signedAt | DATETIME(3) |  | code only |  |
| `signHash` | signHash | VARCHAR(191) |  | code only |  |
| `amendVersion` | amendVersion | INT |  | code only |  |
| `amendReason` | amendReason | TEXT |  | code only |  |
| `amendedAt` | amendedAt | DATETIME(3) |  | code only |  |
| `amendedBy` | amendedBy | VARCHAR(191) |  | code only |  |
| `amendments` | diagnostic_orders_amendments.(one row per element) |  |  | code only | seq = array position |
| `amendments[].<entry>` | diagnostic_orders_amendments.at, by, detail | JSON |  | code only | snapshot of the earlier values; not present in data today |

### `encounters` → `encounters`

Primary key: `id` VARCHAR(191). Records: 21 in store, 5 in live-copy. Also writes to: `encounter_diagnoses`, `encounters_advice_flags`, `encounters_certificates`, `encounters_nurse_assessments`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 21 / 5 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 21 / 5 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 21 / 5 |  |
| `encounterNo` | encounterNo | VARCHAR(191) | UQ | 21 / 5 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 21 / 5 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 21 / 5 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | FK → appointments | 21 / 5 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 21 / 5 |  |
| `status` | status | VARCHAR(191) | IDX | 21 / 5 |  |
| `rxStatus` | rxStatus | VARCHAR(191) |  | 21 / 5 |  |
| `pharmacyStatus` | pharmacyStatus | VARCHAR(191) |  | 21 / 5 |  |
| `startedAt` | startedAt | DATETIME(3) |  | 21 / 5 |  |
| `waitingSince` | waitingSince | DATETIME(3) |  | 21 / 5 |  |
| `chiefComplaint` | chiefComplaint | TEXT |  | 21 / 5 |  |
| `generalExam` | generalExam | TEXT |  | 21 / 5 |  |
| `systemicExam` | systemicExam | TEXT |  | 21 / 5 |  |
| `physicalFindings` | physicalFindings | TEXT |  | 21 / 5 |  |
| `observations` | observations | TEXT |  | 21 / 5 |  |
| `clinicalNotes` | clinicalNotes | TEXT |  | 21 / 5 |  |
| `examinationSavedAt` | examinationSavedAt | DATETIME(3) |  | 21 / 5 | "" ⇄ NULL |
| `diagnoses` | encounter_diagnoses.(one row per element) |  |  | 21 / 5 | seq = array position |
| `diagnoses[].type` | encounter_diagnoses.type | VARCHAR(191) |  | 14 / 2 |  |
| `diagnoses[].name` | encounter_diagnoses.name | VARCHAR(191) |  | 14 / 2 |  |
| `diagnoses[].icd10` | encounter_diagnoses.icd10 | VARCHAR(191) |  | 14 / 2 |  |
| `diagnoses[].status` | encounter_diagnoses.status | VARCHAR(191) |  | 14 / 2 |  |
| `diagnoses[].notes` | encounter_diagnoses.notes | TEXT |  | 14 / 2 |  |
| `diagnoses[].attendance` | encounter_diagnoses.attendance | VARCHAR(191) |  | 7 / 0 |  |
| `diagnoses[].dxType` | encounter_diagnoses.dxType | VARCHAR(191) |  | 7 / 0 |  |
| `diagnoses[].drg` | encounter_diagnoses.drg | VARCHAR(191) |  | 7 / 0 |  |
| `diagnoses[].dxStatus` | encounter_diagnoses.dxStatus | VARCHAR(191) |  | 7 / 0 |  |
| `diagnoses[].adverse` | encounter_diagnoses.adverse | VARCHAR(191) |  | 7 / 0 |  |
| `diagnoses[].by` | encounter_diagnoses.by | VARCHAR(191) |  | 7 / 0 |  |
| `diagnosisSavedAt` | diagnosisSavedAt | DATETIME(3) |  | 21 / 5 | "" ⇄ NULL |
| `completedAt` | completedAt | DATETIME(3) |  | 21 / 5 | "" ⇄ NULL |
| `followUpDate` | followUpDate | DATE |  | 21 / 5 | "" ⇄ NULL |
| `summaryNotes` | summaryNotes | TEXT |  | 21 / 5 |  |
| `adviceText` | adviceText | TEXT |  | 1 / 0 |  |
| `investigationAdviceText` | investigationAdviceText | TEXT |  | 1 / 0 |  |
| `adviceFlags` | encounters_advice_flags.(one row per element) |  |  | 1 / 0 | seq = array position |
| `adviceFlags[]` | encounters_advice_flags.value | VARCHAR(191) |  | 4 / 0 |  |
| `certificates` | encounters_certificates.(one row per element) |  |  | 2 / 0 | seq = array position |
| `certificates[].id` | encounters_certificates.id | VARCHAR(191) |  | 2 / 0 |  |
| `certificates[].type` | encounters_certificates.type | VARCHAR(191) |  | 2 / 0 |  |
| `certificates[].fromDate` | encounters_certificates.fromDate | DATE |  | 2 / 0 |  |
| `certificates[].toDate` | encounters_certificates.toDate | DATE |  | 2 / 0 |  |
| `certificates[].remarks` | encounters_certificates.remarks | TEXT |  | 2 / 0 |  |
| `certificates[].body` | encounters_certificates.body | TEXT |  | 2 / 0 |  |
| `certificates[].authorizedId` | encounters_certificates.authorizedId | VARCHAR(191) | FK → staff | 2 / 0 |  |
| `certificates[].finalized` | encounters_certificates.finalized | TINYINT(1) |  | 2 / 0 |  |
| `certificates[].issuedAt` | encounters_certificates.issuedAt | DATETIME(3) |  | 2 / 0 |  |
| `certificates[].issuedBy` | encounters_certificates.issuedBy | VARCHAR(191) |  | 2 / 0 |  |
| `uploadedRx` | uploadedRx | VARCHAR(191) |  | 4 / 2 |  |
| `triage` | triage | VARCHAR(191) |  | 1 / 0 |  |
| `erDisposition` | erDisposition | VARCHAR(191) |  | 1 / 0 |  |
| `erDispositionNote` | erDispositionNote | TEXT |  | 1 / 0 |  |
| `nurseAssessments` | encounters_nurse_assessments.(one row per element) |  |  | code only | seq = array position |
| `nurseAssessments[].form` | encounters_nurse_assessments.form | VARCHAR(191) |  | code only |  |
| `nurseAssessments[].text` | encounters_nurse_assessments.text | TEXT |  | code only |  |
| `nurseAssessments[].savedAt` | encounters_nurse_assessments.savedAt | DATETIME(3) |  | code only |  |

### `vitals` → `vitals`

Primary key: `id` VARCHAR(191). Records: 8 in store, 5 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 8 / 5 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 8 / 5 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 8 / 5 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 8 / 5 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | FK → appointments | 8 / 5 |  |
| `bp` | bp | VARCHAR(191) |  | 8 / 5 |  |
| `pulse` | pulse | DECIMAL(10,2) |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `temperature` | temperature | DOUBLE |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `spo2` | spo2 | DECIMAL(10,2) |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `respiratoryRate` | respiratoryRate | DECIMAL(10,2) |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `weight` | weight | DECIMAL(10,2) |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `height` | height | DECIMAL(10,2) |  | 8 / 5 | text or number in JSON; "" ⇄ NULL |
| `recordedBy` | recordedBy | VARCHAR(191) |  | 8 / 5 |  |
| `recordedAt` | recordedAt | DATETIME(3) |  | 8 / 5 |  |
| `sugarF` | sugarF | VARCHAR(191) |  | 5 / 0 |  |
| `sugarR` | sugarR | VARCHAR(191) |  | 5 / 0 |  |
| `urineOutput` | urineOutput | VARCHAR(191) |  | 5 / 0 |  |
| `avpu` | avpu | VARCHAR(191) |  | 5 / 0 |  |
| `trauma` | trauma | VARCHAR(191) |  | 5 / 0 |  |
| `mobility` | mobility | VARCHAR(191) |  | 5 / 0 |  |
| `oxygen` | oxygen | VARCHAR(191) |  | 5 / 0 |  |
| `comments` | comments | TEXT |  | 5 / 0 |  |
| `bmi` | bmi | VARCHAR(191) |  | 5 / 0 |  |
| `score` | score | DECIMAL(10,2) |  | 6 / 0 | text or number in JSON; "" ⇄ NULL |
| `triage` | triage | VARCHAR(191) |  | 6 / 0 |  |

### `pharmacyOrders` → `pharmacy_orders`

Primary key: `id` VARCHAR(191). Records: 12 in store, 0 in live-copy. Also writes to: `pharmacy_orders_lines`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 12 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 12 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 12 / 0 |  |
| `prescriptionId` | prescriptionId | VARCHAR(191) | FK → prescriptions | 12 / 0 |  |
| `rxNo` | rxNo | VARCHAR(191) |  | 12 / 0 |  |
| `encounterId` | encounterId | VARCHAR(191) | FK → encounters | 12 / 0 | "" ⇄ NULL |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 12 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 12 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 12 / 0 |  |
| `closed` | closed | TINYINT(1) |  | 12 / 0 |  |
| `sentAt` | sentAt | DATETIME(3) |  | 12 / 0 |  |
| `billNo` | billNo | VARCHAR(191) |  | 12 / 0 |  |
| `billAmount` | billAmount | DECIMAL(14,2) |  | 12 / 0 |  |
| `dispensedAt` | dispensedAt | DATETIME(3) |  | 12 / 0 | "" ⇄ NULL |
| `lines` | pharmacy_orders_lines.(one row per element) |  |  | 12 / 0 | seq = array position |
| `lines[].medicine` | pharmacy_orders_lines.medicine | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].generic` | pharmacy_orders_lines.generic | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].strength` | pharmacy_orders_lines.strength | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].dosage` | pharmacy_orders_lines.dosage | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].frequency` | pharmacy_orders_lines.frequency | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].duration` | pharmacy_orders_lines.duration | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].route` | pharmacy_orders_lines.route | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].food` | pharmacy_orders_lines.food | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].notes` | pharmacy_orders_lines.notes | TEXT |  | 23 / 0 |  |
| `lines[].prescribedQty` | pharmacy_orders_lines.prescribedQty | DECIMAL(14,4) |  | 23 / 0 |  |
| `lines[].dispensedQty` | pharmacy_orders_lines.dispensedQty | DECIMAL(14,4) |  | 23 / 0 |  |
| `lines[].unitPrice` | pharmacy_orders_lines.unitPrice | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].amount` | pharmacy_orders_lines.amount | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].status` | pharmacy_orders_lines.status | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].note` | pharmacy_orders_lines.note | TEXT |  | 23 / 0 |  |
| `lines[].priceOverride` | pharmacy_orders_lines.priceOverride | DECIMAL(14,2) |  | 2 / 0 |  |
| `dispensedBy` | dispensedBy | VARCHAR(191) |  | 7 / 0 |  |
| `manual` | manual | TINYINT(1) |  | 4 / 0 |  |
| `enteredBy` | enteredBy | VARCHAR(191) |  | 4 / 0 |  |
| `writtenOn` | writtenOn | DATE |  | 4 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 3 / 0 |  |
| `ipd` | ipd | TINYINT(1) |  | 3 / 0 |  |

### `medicineStock` → `medicines`

Primary key: `id` VARCHAR(191). Records: 5 in store, 20 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 5 / 20 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 5 / 20 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 5 / 20 |  |
| `name` | name | VARCHAR(191) |  | 5 / 20 |  |
| `generic` | genericName | VARCHAR(191) |  | 5 / 20 | reuses existing column |
| `strength` | strength | VARCHAR(191) |  | 5 / 20 |  |
| `form` | medicineForm | VARCHAR(191) |  | 5 / 20 | reuses existing column |
| `stock` | stock | DECIMAL(14,4) |  | 5 / 20 |  |
| `unitPrice` | sellingPrice | DECIMAL(14,2) |  | 5 / 20 | reuses existing column |
| `reorderLevel` | reorderLevel | DECIMAL(14,4) |  | 5 / 20 |  |
| `batchNo` | batchNumber | VARCHAR(191) |  | 5 / 20 | reuses existing column |
| `expiryDate` | expiryDate | DATE |  | 5 / 20 |  |
| `category` | category | VARCHAR(191) |  | 1 / 20 |  |
| `manufacturer` | manufacturer | VARCHAR(191) |  | 1 / 20 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 20 |  |

### `stockLedger` → `medicine_stock_transactions`

Primary key: `id` VARCHAR(191). Records: 9 in store, 0 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 9 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 9 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 9 / 0 |  |
| `medicineId` | medicineId | VARCHAR(191) | FK → medicines | 9 / 0 |  |
| `medicineName` | medicineName | VARCHAR(191) |  | 9 / 0 |  |
| `type` | type | VARCHAR(191) |  | 9 / 0 |  |
| `quantity` | quantity | DECIMAL(14,4) |  | 9 / 0 |  |
| `balance` | newStock | DECIMAL(14,4) |  | 9 / 0 | reuses existing column |
| `reference` | reference | VARCHAR(191) |  | 9 / 0 |  |
| `orderId` | orderId | VARCHAR(191) | FK → pharmacy_orders | 9 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 9 / 0 |  |
| `by` | by | VARCHAR(191) |  | 9 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 9 / 0 |  |

### `samples` → `lab_samples`

Primary key: `id` VARCHAR(191). Records: 4 in store, 2 in live-copy. Also writes to: `lab_samples_order_ids`, `lab_samples_prints`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 2 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 2 |  |
| `sampleNo` | sampleNo | VARCHAR(191) | UQ | 4 / 2 |  |
| `barcode` | barcode | VARCHAR(191) |  | 4 / 2 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 4 / 2 |  |
| `requestNo` | requestNo | VARCHAR(191) |  | 4 / 2 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 4 / 2 |  |
| `orderIds` | lab_samples_order_ids.(one row per element) |  |  | 4 / 2 | seq = array position |
| `orderIds[]` | lab_samples_order_ids.orderId | VARCHAR(191) | FK → diagnostic_orders | 4 / 2 |  |
| `testNames` | testNames | TEXT |  | 4 / 2 |  |
| `specimen` | specimen | VARCHAR(191) |  | 4 / 2 |  |
| `container` | container | VARCHAR(191) |  | 4 / 2 |  |
| `priority` | priority | VARCHAR(191) |  | 4 / 2 |  |
| `collectedBy` | collectedBy | VARCHAR(191) |  | 4 / 2 |  |
| `collectedAt` | collectedAt | DATETIME(3) |  | 4 / 2 |  |
| `remarks` | remarks | TEXT |  | 4 / 2 |  |
| `source` | source | VARCHAR(191) |  | 4 / 2 |  |
| `homeCollectionId` | homeCollectionId | VARCHAR(191) | FK → lab_home_collections | 4 / 2 | "" ⇄ NULL |
| `recollectionOf` | recollectionOf | VARCHAR(191) |  | 4 / 2 |  |
| `prints` | lab_samples_prints.(one row per element) |  |  | 4 / 2 | seq = array position |
| `prints[].by` | lab_samples_prints.by | VARCHAR(191) |  | code only |  |
| `prints[].at` | lab_samples_prints.at | DATETIME(3) |  | code only |  |
| `prints[].reprint` | lab_samples_prints.reprint | TINYINT(1) |  | code only |  |
| `prints[].reason` | lab_samples_prints.reason | TEXT |  | code only |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 2 |  |
| `location` | location | VARCHAR(191) |  | 4 / 2 |  |
| `lastBy` | lastBy | VARCHAR(191) |  | 4 / 2 |  |
| `lastAt` | lastAt | DATETIME(3) |  | 4 / 2 |  |
| `events` | record_logs.(one row per entry) |  |  | 4 / 2 | listName = 'events' |
| `events[].status` | record_logs.status | VARCHAR(191) |  | 12 / 2 |  |
| `events[].by` | record_logs.by | VARCHAR(191) |  | 12 / 2 |  |
| `events[].at` | record_logs.at | DATETIME(3) |  | 12 / 2 |  |
| `events[].location` | record_logs.location | VARCHAR(191) |  | 12 / 2 |  |
| `events[].remarks` | record_logs.remarks | TEXT |  | 7 / 2 |  |
| `fasting` | fasting | VARCHAR(191) |  | 1 / 2 |  |

### `homeCollections` → `lab_home_collections`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `lab_home_collections_order_ids`, `lab_home_collections_sample_nos`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 0 |  |
| `homeNo` | homeNo | VARCHAR(191) |  | 1 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 1 / 0 |  |
| `orderIds` | lab_home_collections_order_ids.(one row per element) |  |  | 1 / 0 | seq = array position |
| `orderIds[]` | lab_home_collections_order_ids.orderId | VARCHAR(191) | FK → diagnostic_orders | 1 / 0 |  |
| `address` | address | TEXT |  | 1 / 0 |  |
| `phone` | phone | VARCHAR(191) |  | 1 / 0 |  |
| `scheduledAt` | scheduledAt | DATETIME(3) |  | 1 / 0 |  |
| `collectorId` | collectorId | VARCHAR(191) | FK → staff | 1 / 0 |  |
| `notes` | notes | TEXT |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `sampleNos` | lab_home_collections_sample_nos.(one row per element) |  |  | 1 / 0 | seq = array position |
| `sampleNos[]` | lab_home_collections_sample_nos.value | VARCHAR(191) |  | 1 / 0 |  |
| `events` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'events' |
| `events[].status` | record_logs.status | VARCHAR(191) |  | 4 / 0 |  |
| `events[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `events[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `events[].remarks` | record_logs.remarks | TEXT |  | 4 / 0 |  |
| `collectedAt` | collectedAt | DATETIME(3) |  | 1 / 0 |  |

### `radRooms` → `rad_rooms`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `modality` | modality | VARCHAR(191) |  | 4 / 0 |  |
| `name` | name | VARCHAR(191) |  | 4 / 0 |  |
| `machine` | machine | VARCHAR(191) |  | 4 / 0 |  |
| `aeTitle` | aeTitle | VARCHAR(191) |  | 4 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 0 |  |
| `slotMinutes` | slotMinutes | INT |  | 4 / 0 |  |
| `openFrom` | openFrom | CHAR(5) |  | 4 / 0 |  |
| `openTo` | openTo | CHAR(5) |  | 4 / 0 |  |
| `notes` | notes | TEXT |  | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 0 |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | 4 / 0 |  |
| `updatedBy` | updatedBy | VARCHAR(191) |  | code only |  |

### `radProtocols` → `rad_protocols`

Primary key: `id` VARCHAR(191). Records: 8 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 8 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 8 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 8 / 0 |  |
| `modality` | modality | VARCHAR(191) |  | 8 / 0 |  |
| `name` | name | VARCHAR(191) |  | 8 / 0 |  |
| `bodyPart` | bodyPart | VARCHAR(191) |  | 8 / 0 |  |
| `views` | views | VARCHAR(191) |  | 8 / 0 |  |
| `contrast` | contrast | VARCHAR(191) |  | 8 / 0 |  |
| `minutes` | minutes | INT |  | 8 / 0 |  |
| `drl` | drl | VARCHAR(191) |  | 8 / 0 |  |
| `drlUnit` | drlUnit | VARCHAR(191) |  | 8 / 0 |  |
| `prep` | prep | VARCHAR(191) |  | 8 / 0 |  |
| `active` | active | TINYINT(1) |  | 8 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 8 / 0 |  |
| `updatedBy` | updatedBy | VARCHAR(191) |  | code only |  |

### `reportSignatures` → `report_signatures`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 1 / 0 |  |
| `staffId` | staffId | VARCHAR(191) | FK → staff | 1 / 0 |  |
| `displayName` | displayName | VARCHAR(191) |  | 1 / 0 |  |
| `designation` | designation | VARCHAR(191) |  | 1 / 0 |  |
| `qualification` | qualification | VARCHAR(191) |  | 1 / 0 |  |
| `regNo` | regNo | VARCHAR(191) |  | 1 / 0 |  |
| `department` | department | VARCHAR(191) |  | 1 / 0 |  |
| `image` | image | TEXT |  | 1 / 0 |  |
| `validUntil` | validUntil | DATE |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `pinSalt` | pinSalt | VARCHAR(191) |  | 1 / 0 |  |
| `pinHash` | pinHash | VARCHAR(191) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `updatedBy` | updatedBy | VARCHAR(191) |  | code only |  |

### `reportDownloads` → `report_downloads`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy. Also writes to: `report_downloads_order_ids`, `report_downloads_patient_ids`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `at` | at | DATETIME(3) | IDX | code only |  |
| `by` | by | VARCHAR(191) |  | code only |  |
| `purpose` | purpose | VARCHAR(191) |  | code only |  |
| `note` | note | TEXT |  | code only |  |
| `kind` | kind | VARCHAR(191) |  | code only |  |
| `fileName` | fileName | VARCHAR(191) |  | code only |  |
| `count` | count | INT |  | code only |  |
| `orderIds` | report_downloads_order_ids.(one row per element) |  |  | code only | seq = array position |
| `orderIds[]` | report_downloads_order_ids.orderId | VARCHAR(191) | FK → diagnostic_orders | code only |  |
| `requestNos` | requestNos | VARCHAR(191) |  | code only |  |
| `patientIds` | report_downloads_patient_ids.(one row per element) |  |  | code only | seq = array position |
| `patientIds[]` | report_downloads_patient_ids.patientId | VARCHAR(191) | FK → patients | code only |  |
| `id` | id | VARCHAR(191) | PK | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | code only |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | code only |  |

### `equipment` → `equipment`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `name` | name | VARCHAR(191) |  | 4 / 0 |  |
| `category` | category | VARCHAR(191) |  | 4 / 0 |  |
| `department` | department | VARCHAR(191) |  | 4 / 0 |  |
| `modality` | modality | VARCHAR(191) |  | 4 / 0 |  |
| `make` | make | VARCHAR(191) |  | 4 / 0 |  |
| `model` | model | VARCHAR(191) |  | 4 / 0 |  |
| `serialNo` | serialNo | VARCHAR(191) |  | 4 / 0 |  |
| `site` | site | VARCHAR(191) |  | 4 / 0 |  |
| `location` | location | VARCHAR(191) |  | 4 / 0 |  |
| `installDate` | installDate | DATE |  | 4 / 0 |  |
| `warrantyUntil` | warrantyUntil | DATE |  | 4 / 0 |  |
| `vendor` | vendor | VARCHAR(191) |  | 4 / 0 |  |
| `vendorContact` | vendorContact | VARCHAR(191) |  | 4 / 0 |  |
| `cost` | cost | DECIMAL(14,2) |  | 4 / 0 |  |
| `criticality` | criticality | VARCHAR(191) |  | 4 / 0 |  |
| `calIntervalDays` | calIntervalDays | INT |  | 4 / 0 |  |
| `calMethod` | calMethod | VARCHAR(191) |  | 4 / 0 |  |
| `notes` | notes | TEXT |  | 4 / 0 |  |
| `retired` | retired | TINYINT(1) |  | 4 / 0 |  |
| `assetNo` | assetNo | VARCHAR(191) |  | 4 / 0 |  |
| `auditLog` | record_logs.(one row per entry) |  |  | 4 / 0 | listName = 'auditLog' |
| `auditLog[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `auditLog[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `auditLog[].action` | record_logs.action | VARCHAR(191) |  | 4 / 0 |  |
| `auditLog[].note` | record_logs.note | TEXT |  | 4 / 0 |  |
| `retiredAt` | retiredAt | DATETIME(3) |  | code only |  |
| `retiredBy` | retiredBy | VARCHAR(191) |  | code only |  |
| `retireReason` | retireReason | TEXT |  | code only |  |

### `eqPlans` → `equipment_plans`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy. Also writes to: `equipment_plans_checklist`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | 4 / 0 |  |
| `title` | title | VARCHAR(191) |  | 4 / 0 |  |
| `frequency` | frequency | VARCHAR(191) |  | 4 / 0 |  |
| `checklist` | equipment_plans_checklist.(one row per element) |  |  | 4 / 0 | seq = array position |
| `checklist[]` | equipment_plans_checklist.value | VARCHAR(191) |  | 16 / 0 |  |
| `assignedTo` | assignedTo | VARCHAR(191) |  | 4 / 0 |  |
| `nextDue` | nextDue | DATE |  | 4 / 0 |  |
| `active` | active | TINYINT(1) |  | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 0 |  |
| `updatedBy` | updatedBy | VARCHAR(191) |  | code only |  |
| `lastDoneAt` | lastDoneAt | DATETIME(3) |  | code only |  |

### `eqWorkOrders` → `equipment_work_orders`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy. Also writes to: `equipment_work_orders_checklist`, `equipment_work_orders_results`, `equipment_work_orders_missed`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `woNo` | woNo | VARCHAR(191) |  | 4 / 0 |  |
| `type` | type | VARCHAR(191) |  | 4 / 0 |  |
| `planId` | planId | VARCHAR(191) | FK → equipment_plans | 4 / 0 |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | 4 / 0 |  |
| `title` | title | VARCHAR(191) |  | 4 / 0 |  |
| `dueDate` | dueDate | DATE |  | 4 / 0 |  |
| `checklist` | equipment_work_orders_checklist.(one row per element) |  |  | 4 / 0 | seq = array position |
| `checklist[]` | equipment_work_orders_checklist.value | VARCHAR(191) |  | 16 / 0 |  |
| `assignedTo` | assignedTo | VARCHAR(191) |  | 4 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 0 |  |
| `startedAt` | startedAt | DATETIME(3) |  | 1 / 0 |  |
| `startedBy` | startedBy | VARCHAR(191) |  | 1 / 0 |  |
| `cancelReason` | cancelReason | TEXT |  | code only |  |
| `cancelledAt` | cancelledAt | DATETIME(3) |  | code only |  |
| `cancelledBy` | cancelledBy | VARCHAR(191) |  | code only |  |
| `doneAt` | doneAt | DATETIME(3) |  | code only |  |
| `doneBy` | doneBy | VARCHAR(191) |  | code only |  |
| `results` | equipment_work_orders_results.entryKey | VARCHAR(191) | PK | code only | one row per object key |
| `results.<key>` | equipment_work_orders_results.value | TINYINT(1) |  | code only |  |
| `missed` | equipment_work_orders_missed.(one row per element) |  |  | code only | seq = array position |
| `missed[]` | equipment_work_orders_missed.value | VARCHAR(191) |  | code only |  |
| `remarks` | remarks | TEXT |  | code only |  |
| `parts` | parts | TEXT |  | code only |  |
| `cost` | cost | DECIMAL(14,2) |  | code only |  |
| `onTime` | onTime | TINYINT(1) |  | code only |  |

### `eqContracts` → `equipment_contracts`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | 4 / 0 |  |
| `type` | type | VARCHAR(191) |  | 4 / 0 |  |
| `vendor` | vendor | VARCHAR(191) |  | 4 / 0 |  |
| `contractNo` | contractNo | VARCHAR(191) |  | 4 / 0 |  |
| `from` | from | DATE |  | 4 / 0 |  |
| `to` | to | DATE |  | 4 / 0 |  |
| `cost` | cost | DECIMAL(14,2) |  | 4 / 0 |  |
| `visitsPerYear` | visitsPerYear | INT |  | 4 / 0 |  |
| `responseHours` | responseHours | INT |  | 4 / 0 |  |
| `contact` | contact | VARCHAR(191) |  | 4 / 0 |  |
| `notes` | notes | TEXT |  | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 0 |  |
| `updatedBy` | updatedBy | VARCHAR(191) |  | code only |  |

### `eqCalibrations` → `equipment_calibrations`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | 4 / 0 |  |
| `date` | date | DATE | IDX | 4 / 0 |  |
| `doneBy` | doneBy | VARCHAR(191) |  | 4 / 0 |  |
| `agency` | agency | VARCHAR(191) |  | 4 / 0 |  |
| `certificateNo` | certificateNo | VARCHAR(191) |  | 4 / 0 |  |
| `standardUsed` | standardUsed | VARCHAR(191) |  | 4 / 0 |  |
| `result` | result | TEXT |  | 4 / 0 |  |
| `nextDue` | nextDue | DATE |  | 4 / 0 |  |
| `remarks` | remarks | TEXT |  | 4 / 0 |  |
| `recordedBy` | recordedBy | VARCHAR(191) |  | 4 / 0 |  |
| `impactReview` | impactReview | VARCHAR(191) |  | 4 / 0 |  |
| `editLog` | record_logs.(one row per entry) |  |  | code only | listName = 'editLog' |
| `editLog[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `editLog[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `editLog[].before.date` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `editLog[].before.result` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `editLog[].before.certificateNo` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |
| `editLog[].before.nextDue` | record_logs.detail JSON | VARCHAR(191) |  | code only |  |

### `eqDowntimes` → `equipment_downtimes`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `dtNo` | dtNo | VARCHAR(191) |  | code only |  |
| `equipmentId` | equipmentId | VARCHAR(191) | FK → equipment | code only |  |
| `startedAt` | startedAt | DATETIME(3) |  | code only |  |
| `severity` | severity | VARCHAR(191) |  | code only |  |
| `problem` | problem | TEXT |  | code only |  |
| `status` | status | VARCHAR(191) | IDX | code only |  |
| `reportedBy` | reportedBy | VARCHAR(191) |  | code only |  |
| `assignedTo` | assignedTo | VARCHAR(191) |  | code only |  |
| `vendorTicket` | vendorTicket | VARCHAR(191) |  | code only |  |
| `steps` | record_logs.(one row per entry) |  |  | code only | listName = 'steps' |
| `steps[].status` | record_logs.status | VARCHAR(191) |  | code only |  |
| `steps[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `steps[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `steps[].note` | record_logs.note | TEXT |  | code only |  |
| `resolvedAt` | resolvedAt | DATETIME(3) |  | code only |  |
| `resolvedBy` | resolvedBy | VARCHAR(191) |  | code only |  |
| `rootCause` | rootCause | TEXT |  | code only |  |
| `action` | action | VARCHAR(191) |  | code only |  |
| `cost` | cost | DECIMAL(14,2) |  | code only |  |
| `postCheck` | postCheck | TINYINT(1) |  | code only |  |
| `minutes` | minutes | INT |  | code only |  |
| `id` | id | VARCHAR(191) | PK | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | code only |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | code only |  |

### `ipdEvents` → `ipd_events`

Primary key: `id` VARCHAR(191). Records: 41 in store, 2 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 41 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 41 / 2 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 41 / 2 |  |
| `type` | type | VARCHAR(191) |  | 41 / 2 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 38 / 2 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 38 / 2 |  |
| `bedId` | bedId | VARCHAR(191) | FK → beds | 41 / 2 |  |
| `by` | by | VARCHAR(191) |  | 41 / 2 |  |
| `text` | text | TEXT |  | 41 / 2 |  |
| `at` | at | DATETIME(3) | IDX | 41 / 2 |  |
| `reason` | reason | TEXT |  | 33 / 0 |  |

### `ipdAdmissionRequests` → `ipd_admission_requests`

Primary key: `id` VARCHAR(191). Records: 3 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 3 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 3 / 1 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 3 / 1 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 3 / 1 |  |
| `admissionType` | admissionType | VARCHAR(191) |  | 3 / 1 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → departments | 3 / 1 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 3 / 1 |  |
| `urgency` | urgency | VARCHAR(191) |  | 3 / 1 |  |
| `provisionalDiagnosis` | provisionalDiagnosis | TEXT |  | 3 / 1 |  |
| `notes` | notes | TEXT |  | 3 / 1 |  |
| `status` | status | VARCHAR(191) | IDX | 3 / 1 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 3 / 1 |  |
| `requestedAt` | requestedAt | DATETIME(3) |  | 3 / 1 |  |
| `processedBy` | processedBy | VARCHAR(191) |  | 3 / 1 |  |
| `processedAt` | processedAt | DATETIME(3) |  | 3 / 1 |  |
| `receptionNote` | receptionNote | TEXT |  | 3 / 1 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 2 / 0 |  |
| `admittedAt` | admittedAt | DATETIME(3) |  | 2 / 0 |  |

### `ipdDischargeRequests` → `ipd_discharge_requests`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 4 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 4 / 0 |  |
| `dischargeType` | dischargeType | VARCHAR(191) |  | 4 / 0 |  |
| `provisionalDiagnosis` | provisionalDiagnosis | TEXT |  | 4 / 0 |  |
| `treatmentSummary` | treatmentSummary | TEXT |  | 4 / 0 |  |
| `notes` | notes | TEXT |  | 4 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 0 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 4 / 0 |  |
| `requestedAt` | requestedAt | DATETIME(3) |  | 4 / 0 |  |
| `processedBy` | processedBy | VARCHAR(191) |  | 4 / 0 |  |
| `processedAt` | processedAt | DATETIME(3) |  | 4 / 0 |  |
| `receptionNote` | receptionNote | TEXT |  | 4 / 0 |  |

### `ipdRounds` → `ipd_rounds`

Primary key: `id` VARCHAR(191). Records: 7 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 7 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 7 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 7 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 7 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 7 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 7 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 7 / 0 |  |
| `doctorName` | doctorName | VARCHAR(191) |  | 7 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 7 / 0 |  |
| `condition` | condition | VARCHAR(191) |  | 7 / 0 |  |
| `notes` | notes | TEXT |  | 7 / 0 |  |
| `medicines` | medicines | TEXT |  | 7 / 0 |  |
| `plan` | plan | TEXT |  | 7 / 0 |  |
| `nextReview` | nextReview | DATE |  | 7 / 0 | "" ⇄ NULL |
| `enteredBy` | enteredBy | VARCHAR(191) |  | 7 / 0 |  |

### `otRequests` → `ot_requests`

Primary key: `id` VARCHAR(191). Records: 3 in store, 0 in live-copy. Also writes to: `record_logs`, `ot_requests_schedule_history`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 3 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 3 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 3 / 0 |  |
| `otNo` | otNo | VARCHAR(191) |  | 3 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 3 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 3 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 3 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 3 / 0 |  |
| `procedure` | procedure | TEXT |  | 3 / 0 |  |
| `reason` | reason | TEXT |  | 3 / 0 |  |
| `priority` | priority | VARCHAR(191) |  | 3 / 0 |  |
| `plannedDate` | plannedDate | DATE |  | 3 / 0 |  |
| `instructions` | instructions | TEXT |  | 3 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 3 / 0 |  |
| `requestedAt` | requestedAt | DATETIME(3) |  | 3 / 0 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 3 / 0 |  |
| `checklist` | (flattened: checklist_*) |  |  | 3 / 0 | NULL columns when the object is absent |
| `checklist.npo` | checklist_npo | TINYINT(1) |  | 2 / 0 |  |
| `checklist.site` | checklist_site | TINYINT(1) |  | 2 / 0 |  |
| `checklist.investigations` | checklist_investigations | TINYINT(1) |  | 2 / 0 |  |
| `checklist.pac` | checklist_pac | TINYINT(1) |  | 2 / 0 |  |
| `checklist.blood` | checklist_blood | TINYINT(1) |  | 2 / 0 |  |
| `checklist.prep` | checklist_prep | TINYINT(1) |  | 2 / 0 |  |
| `checklist.iv` | checklist_iv | TINYINT(1) |  | 2 / 0 |  |
| `consentStatus` | consentStatus | VARCHAR(191) |  | 3 / 0 |  |
| `history` | record_logs.(one row per entry) |  |  | 3 / 0 | listName = 'history' |
| `history[].at` | record_logs.at | DATETIME(3) |  | 13 / 0 |  |
| `history[].status` | record_logs.status | VARCHAR(191) |  | 13 / 0 |  |
| `history[].by` | record_logs.by | VARCHAR(191) |  | 13 / 0 |  |
| `history[].note` | record_logs.note | TEXT |  | 10 / 0 |  |
| `otRoom` | otRoom | VARCHAR(191) |  | 2 / 0 |  |
| `surgeonId` | surgeonId | VARCHAR(191) | FK → staff | 2 / 0 |  |
| `anaesthetistId` | anaesthetistId | VARCHAR(191) | FK → staff | 2 / 0 |  |
| `scheduledAt` | scheduledAt | DATETIME(3) |  | 2 / 0 |  |
| `durationMin` | durationMin | INT |  | 2 / 0 |  |
| `scheduleRemarks` | scheduleRemarks | TEXT |  | 2 / 0 |  |
| `scheduledBy` | scheduledBy | VARCHAR(191) |  | 2 / 0 |  |
| `scheduledOn` | scheduledOn | DATETIME(3) |  | 2 / 0 |  |
| `scheduleHistory` | ot_requests_schedule_history.(one row per element) |  |  | 2 / 0 | seq = array position |
| `scheduleHistory[].otRoom` | ot_requests_schedule_history.otRoom | VARCHAR(191) |  | code only |  |
| `scheduleHistory[].surgeonId` | ot_requests_schedule_history.surgeonId | VARCHAR(191) | FK → staff | code only |  |
| `scheduleHistory[].anaesthetistId` | ot_requests_schedule_history.anaesthetistId | VARCHAR(191) | FK → staff | code only |  |
| `scheduleHistory[].scheduledAt` | ot_requests_schedule_history.scheduledAt | DATETIME(3) |  | code only |  |
| `scheduleHistory[].durationMin` | ot_requests_schedule_history.durationMin | INT |  | code only |  |
| `scheduleHistory[].remarks` | ot_requests_schedule_history.remarks | TEXT |  | code only |  |
| `scheduleHistory[].bookedBy` | ot_requests_schedule_history.bookedBy | VARCHAR(191) |  | code only |  |
| `scheduleHistory[].changedAt` | ot_requests_schedule_history.changedAt | DATETIME(3) |  | code only |  |
| `scheduleHistory[].changedBy` | ot_requests_schedule_history.changedBy | VARCHAR(191) |  | code only |  |
| `consentNote` | consentNote | TEXT |  | 2 / 0 |  |
| `checklistAt` | checklistAt | DATETIME(3) |  | 2 / 0 |  |
| `checklistBy` | checklistBy | VARCHAR(191) |  | 2 / 0 |  |
| `startedAt` | startedAt | DATETIME(3) |  | 2 / 0 |  |
| `endedAt` | endedAt | DATETIME(3) |  | 2 / 0 |  |
| `completedBy` | completedBy | VARCHAR(191) |  | 2 / 0 |  |
| `procedureDone` | procedureDone | VARCHAR(191) |  | 2 / 0 |  |
| `anaesthesiaType` | anaesthesiaType | VARCHAR(191) |  | 2 / 0 |  |
| `findings` | findings | TEXT |  | 2 / 0 |  |
| `complications` | complications | TEXT |  | 2 / 0 |  |
| `postOpNotes` | postOpNotes | TEXT |  | 2 / 0 |  |
| `billable` | billable | TINYINT(1) |  | 2 / 0 |  |
| `serviceId` | serviceId | VARCHAR(191) | FK → services | 2 / 0 | "" ⇄ NULL |
| `chargeAmount` | chargeAmount | DECIMAL(14,2) |  | 2 / 0 |  |
| `editedAt` | editedAt | DATETIME(3) |  | 1 / 0 |  |
| `editedBy` | editedBy | VARCHAR(191) |  | 1 / 0 |  |
| `rejectedAt` | rejectedAt | DATETIME(3) |  | code only |  |
| `rejectedBy` | rejectedBy | VARCHAR(191) |  | code only |  |
| `rejectReason` | rejectReason | TEXT |  | code only |  |
| `cancelledAt` | cancelledAt | DATETIME(3) |  | code only |  |
| `cancelledBy` | cancelledBy | VARCHAR(191) |  | code only |  |
| `cancelReason` | cancelReason | TEXT |  | code only |  |

### `icuRequests` → `icu_requests`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 4 / 0 |  |
| `reqNo` | reqNo | VARCHAR(191) |  | 4 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 4 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 4 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 4 / 0 |  |
| `direction` | direction | VARCHAR(191) |  | 4 / 0 |  |
| `icuType` | icuType | VARCHAR(191) |  | 4 / 0 |  |
| `reason` | reason | TEXT |  | 4 / 0 |  |
| `priority` | priority | VARCHAR(191) |  | 4 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | 4 / 0 |  |
| `fromBedId` | fromBedId | VARCHAR(191) | FK → beds | 4 / 0 |  |
| `fromText` | fromText | TEXT |  | 4 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 0 |  |
| `requestedAt` | requestedAt | DATETIME(3) |  | 4 / 0 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 4 / 0 |  |
| `transferId` | transferId | VARCHAR(191) | FK → patient_transfers | 4 / 0 |  |
| `toBedId` | toBedId | VARCHAR(191) | FK → beds | 4 / 0 |  |
| `toText` | toText | TEXT |  | 4 / 0 |  |
| `doneAt` | doneAt | DATETIME(3) |  | 4 / 0 |  |
| `doneBy` | doneBy | VARCHAR(191) |  | 4 / 0 |  |
| `cancelReason` | cancelReason | TEXT |  | code only |  |

### `icuNotes` → `icu_notes`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | code only |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | code only |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | code only |  |
| `bedId` | bedId | VARCHAR(191) | FK → beds | code only |  |
| `kind` | kind | VARCHAR(191) |  | code only |  |
| `at` | at | DATETIME(3) | IDX | code only |  |
| `vitals` | (flattened: vitals_*) |  |  | code only | NULL columns when the object is absent |
| `vitals.hr` | vitals_hr | VARCHAR(191) |  | code only |  |
| `vitals.sbp` | vitals_sbp | VARCHAR(191) |  | code only |  |
| `vitals.dbp` | vitals_dbp | VARCHAR(191) |  | code only |  |
| `vitals.rr` | vitals_rr | VARCHAR(191) |  | code only |  |
| `vitals.spo2` | vitals_spo2 | VARCHAR(191) |  | code only |  |
| `vitals.temp` | vitals_temp | VARCHAR(191) |  | code only |  |
| `vitals.gcs` | vitals_gcs | VARCHAR(191) |  | code only |  |
| `vitals.support` | vitals_support | VARCHAR(191) |  | code only |  |
| `text` | text | TEXT |  | code only |  |
| `treatment` | treatment | TEXT |  | code only |  |
| `doctorId` | doctorId | VARCHAR(191) | FK → staff | code only |  |
| `by` | by | VARCHAR(191) |  | code only |  |
| `role` | role | VARCHAR(191) |  | code only |  |
| `id` | id | VARCHAR(191) | PK | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | code only |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | code only |  |

### `icuCharges` → `icu_charges`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 0 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 2 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | FK → admissions | 2 / 0 |  |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 2 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | FK → patients | 2 / 0 |  |
| `serviceId` | serviceId | VARCHAR(191) | FK → services | 2 / 0 | "" ⇄ NULL |
| `name` | name | VARCHAR(191) |  | 2 / 0 |  |
| `category` | category | VARCHAR(191) |  | 2 / 0 |  |
| `qty` | qty | DECIMAL(14,4) |  | 2 / 0 |  |
| `rate` | rate | DECIMAL(14,4) |  | 2 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 2 / 0 |  |
| `date` | date | DATE | IDX | 2 / 0 |  |
| `notes` | notes | TEXT |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `by` | by | VARCHAR(191) |  | 2 / 0 |  |
| `removedBy` | removedBy | VARCHAR(191) |  | code only |  |
| `removeReason` | removeReason | TEXT |  | code only |  |
| `removedAt` | removedAt | DATETIME(3) |  | code only |  |

### `diagnosisMaster` → `diagnosis_master`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `name` | name | VARCHAR(191) |  | code only |  |
| `icd10` | icd10 | VARCHAR(191) |  | code only |  |
| `status` | status | VARCHAR(191) | IDX | code only |  |
| `addedBy` | addedBy | VARCHAR(191) |  | code only |  |
| `addedByRole` | addedByRole | VARCHAR(191) |  | code only |  |
| `addedAt` | addedAt | DATETIME(3) |  | code only |  |
| `id` | id | VARCHAR(191) | PK | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | code only |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | code only |  |

### `otRoomMaster` → `ot_room_master`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | code only |  |

## HR (`hr.json`)

### `departments` → `hr_departments`

Primary key: `id` VARCHAR(191). Records: 18 in store, 11 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 18 / 11 |  |
| `name` | name | VARCHAR(191) |  | 18 / 11 |  |
| `code` | code | VARCHAR(191) | UQ | 18 / 11 |  |
| `head` | head | VARCHAR(191) |  | 17 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 18 / 11 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 2 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 2 / 0 |  |

### `designations` → `hr_designations`

Primary key: `id` VARCHAR(191). Records: 18 in store, 15 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 18 / 15 |  |
| `name` | name | VARCHAR(191) |  | 18 / 15 |  |
| `code` | code | VARCHAR(191) | UQ | 17 / 15 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → hr_departments | 18 / 15 |  |
| `grade` | grade | VARCHAR(191) |  | 18 / 15 |  |
| `clinical` | clinical | TINYINT(1) |  | 18 / 15 |  |
| `status` | status | VARCHAR(191) | IDX | 18 / 15 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |

### `shifts` → `hr_shifts`

Primary key: `id` VARCHAR(191). Records: 4 in store, 4 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 4 |  |
| `name` | name | VARCHAR(191) |  | 4 / 4 |  |
| `code` | code | VARCHAR(191) |  | 4 / 4 |  |
| `start` | start | CHAR(5) |  | 4 / 4 |  |
| `end` | end | CHAR(5) |  | 4 / 4 |  |
| `graceMinutes` | graceMinutes | INT |  | 4 / 4 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 4 |  |

### `leaveTypes` → `hr_leave_types`

Primary key: `id` VARCHAR(191). Records: 6 in store, 6 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 6 |  |
| `name` | name | VARCHAR(191) |  | 6 / 6 |  |
| `code` | code | VARCHAR(191) |  | 6 / 6 |  |
| `annual` | annual | DECIMAL(10,2) |  | 6 / 6 |  |
| `paid` | paid | TINYINT(1) |  | 6 / 6 |  |
| `gender` | gender | VARCHAR(191) |  | 6 / 6 |  |
| `noticeDays` | noticeDays | INT |  | 6 / 6 |  |
| `countHolidays` | countHolidays | TINYINT(1) |  | 6 / 6 |  |
| `status` | status | VARCHAR(191) | IDX | 6 / 6 |  |

### `holidays` → `hr_holidays`

Primary key: `id` VARCHAR(191). Records: 11 in store, 10 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 11 / 10 |  |
| `date` | date | DATE | IDX | 11 / 10 |  |
| `name` | name | VARCHAR(191) |  | 11 / 10 |  |
| `status` | status | VARCHAR(191) | IDX | 11 / 10 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |

### `salaryComponents` → `hr_salary_components`

Primary key: `id` VARCHAR(191). Records: 5 in store, 5 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 5 / 5 |  |
| `code` | code | VARCHAR(191) |  | 5 / 5 |  |
| `name` | name | VARCHAR(191) |  | 5 / 5 |  |
| `type` | type | VARCHAR(191) |  | 5 / 5 |  |
| `pfWage` | pfWage | TINYINT(1) |  | 5 / 5 |  |
| `status` | status | VARCHAR(191) | IDX | 5 / 5 |  |

### `salaryStructures` → `hr_salary_structures`

Primary key: `id` VARCHAR(191). Records: 5 in store, 3 in live-copy. Also writes to: `hr_salary_structures_lines`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 5 / 3 |  |
| `name` | name | VARCHAR(191) |  | 5 / 3 |  |
| `description` | description | TEXT |  | 5 / 3 |  |
| `lines` | hr_salary_structures_lines.(one row per element) |  |  | 5 / 3 | seq = array position |
| `lines[].code` | hr_salary_structures_lines.code | VARCHAR(191) |  | 19 / 11 |  |
| `lines[].name` | hr_salary_structures_lines.name | VARCHAR(191) |  | 19 / 11 |  |
| `lines[].calc` | hr_salary_structures_lines.calc | VARCHAR(191) |  | 19 / 11 |  |
| `lines[].value` | hr_salary_structures_lines.value | DECIMAL(14,2) |  | 19 / 11 |  |
| `lines[].pfWage` | hr_salary_structures_lines.pfWage | TINYINT(1) |  | 19 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 5 / 3 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 5 / 3 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 5 / 3 |  |

### `requisitions` → `hr_requisitions`

Primary key: `id` VARCHAR(191). Records: 4 in store, 3 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 3 |  |
| `no` | no | VARCHAR(191) | UQ | 4 / 3 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → hr_departments | 4 / 3 |  |
| `designationId` | designationId | VARCHAR(191) | FK → hr_designations | 4 / 3 |  |
| `positions` | positions | INT |  | 4 / 3 |  |
| `filled` | filled | INT |  | 4 / 3 |  |
| `employmentType` | employmentType | VARCHAR(191) |  | 4 / 3 |  |
| `requiredBy` | requiredBy | DATE |  | 4 / 3 |  |
| `justification` | justification | TEXT |  | 4 / 3 |  |
| `budgetMin` | budgetMin | DECIMAL(14,2) |  | 4 / 3 |  |
| `budgetMax` | budgetMax | DECIMAL(14,2) |  | 4 / 3 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 3 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 3 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 3 |  |
| `approvedBy` | approvedBy | VARCHAR(191) |  | 4 / 2 |  |
| `approvedAt` | approvedAt | DATETIME(3) |  | 4 / 2 |  |
| `log` | record_logs.(one row per entry) |  |  | 4 / 3 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 5 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 5 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 5 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 5 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 5 / 0 |  |
| `remarks` | remarks | TEXT |  | 2 / 0 |  |

### `candidates` → `hr_candidates`

Primary key: `id` VARCHAR(191). Records: 5 in store, 4 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 5 / 4 |  |
| `no` | no | VARCHAR(191) | UQ | 5 / 4 |  |
| `requisitionId` | requisitionId | VARCHAR(191) | FK → hr_requisitions | 5 / 4 |  |
| `name` | name | VARCHAR(191) |  | 5 / 4 |  |
| `phone` | phone | VARCHAR(191) |  | 5 / 4 |  |
| `email` | email | VARCHAR(191) |  | 5 / 4 |  |
| `qualification` | qualification | VARCHAR(191) |  | 5 / 4 |  |
| `experienceYears` | experienceYears | DECIMAL(10,2) |  | 5 / 4 |  |
| `source` | source | VARCHAR(191) |  | 5 / 4 |  |
| `currentCtc` | currentCtc | DECIMAL(14,2) |  | 5 / 4 |  |
| `expectedCtc` | expectedCtc | DECIMAL(14,2) |  | 5 / 4 |  |
| `status` | status | VARCHAR(191) | IDX | 5 / 4 |  |
| `appliedAt` | appliedAt | DATETIME(3) |  | 5 / 4 |  |
| `log` | record_logs.(one row per entry) |  |  | 5 / 4 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 8 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 8 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 8 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 8 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 8 / 0 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 2 / 1 |  |
| `offerNo` | offerNo | VARCHAR(191) |  | 2 / 1 |  |
| `offeredCtc` | offeredCtc | DECIMAL(14,2) |  | 2 / 1 |  |
| `joiningDate` | joiningDate | DATE |  | 2 / 1 |  |
| `offerStatus` | offerStatus | VARCHAR(191) |  | 2 / 1 |  |
| `selectedBy` | selectedBy | VARCHAR(191) |  | 1 / 0 |  |
| `selectedAt` | selectedAt | DATETIME(3) |  | 1 / 0 |  |
| `offerValidTill` | offerValidTill | DATE |  | 1 / 0 |  |
| `offeredBy` | offeredBy | VARCHAR(191) |  | 1 / 0 |  |

### `interviews` → `hr_interviews`

Primary key: `id` VARCHAR(191). Records: 3 in store, 2 in live-copy. Also writes to: `hr_interviews_panel_ids`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 3 / 2 |  |
| `candidateId` | candidateId | VARCHAR(191) | FK → hr_candidates | 3 / 2 |  |
| `requisitionId` | requisitionId | VARCHAR(191) | FK → hr_requisitions | 3 / 2 |  |
| `round` | round | VARCHAR(191) |  | 3 / 2 |  |
| `date` | date | DATE | IDX | 3 / 2 |  |
| `time` | time | CHAR(5) |  | 3 / 2 |  |
| `mode` | mode | VARCHAR(191) |  | 3 / 2 |  |
| `panelIds` | hr_interviews_panel_ids.(one row per element) |  |  | 3 / 2 | seq = array position |
| `panelIds[]` | hr_interviews_panel_ids.panelId | VARCHAR(191) | FK → hr_employees | 4 / 2 |  |
| `status` | status | VARCHAR(191) | IDX | 3 / 2 |  |
| `score` | score | DECIMAL(10,2) |  | 3 / 2 | text or number in JSON; "" ⇄ NULL |
| `feedback` | feedback | TEXT |  | 3 / 2 |  |
| `result` | result | TEXT |  | 3 / 2 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 3 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 3 / 2 |  |
| `recordedBy` | recordedBy | VARCHAR(191) |  | 1 / 0 |  |
| `recordedAt` | recordedAt | DATETIME(3) |  | 1 / 0 |  |

### `employees` → `hr_employees`

Primary key: `id` VARCHAR(191). Records: 34 in store, 24 in live-copy. Also writes to: `hr_employees_weekly_off`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 34 / 24 |  |
| `code` | code | VARCHAR(191) | UQ | 34 / 24 |  |
| `firstName` | firstName | VARCHAR(191) |  | 34 / 24 |  |
| `lastName` | lastName | VARCHAR(191) |  | 34 / 24 |  |
| `gender` | gender | VARCHAR(191) |  | 34 / 24 |  |
| `dob` | dob | DATE |  | 34 / 24 | "" ⇄ NULL |
| `doj` | doj | DATE |  | 34 / 24 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → hr_departments | 34 / 24 |  |
| `designationId` | designationId | VARCHAR(191) | FK → hr_designations | 34 / 24 |  |
| `shiftId` | shiftId | VARCHAR(191) | FK → hr_shifts | 34 / 24 |  |
| `weeklyOff` | hr_employees_weekly_off.(one row per element) |  |  | 34 / 24 | seq = array position |
| `weeklyOff[]` | hr_employees_weekly_off.value | INT |  | 34 / 24 |  |
| `type` | type | VARCHAR(191) |  | 34 / 24 |  |
| `employmentType` | employmentType | VARCHAR(191) |  | 34 / 24 |  |
| `email` | email | VARCHAR(191) |  | 34 / 24 |  |
| `phone` | phone | VARCHAR(191) |  | 34 / 24 |  |
| `address` | address | TEXT |  | 34 / 24 |  |
| `qualification` | qualification | VARCHAR(191) |  | 34 / 24 |  |
| `bloodGroup` | bloodGroup | VARCHAR(191) |  | 34 / 24 |  |
| `emergencyName` | emergencyName | VARCHAR(191) |  | 34 / 24 |  |
| `emergencyPhone` | emergencyPhone | VARCHAR(191) |  | 34 / 24 |  |
| `reportingToId` | reportingToId | VARCHAR(191) | FK → hr_employees | 34 / 24 | "" ⇄ NULL |
| `status` | status | VARCHAR(191) | IDX | 34 / 24 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 34 / 24 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 34 / 24 |  |
| `log` | record_logs.(one row per entry) |  |  | 34 / 24 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 5 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 5 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 5 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 5 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 5 / 0 |  |
| `lastWorkingDay` | lastWorkingDay | DATE |  | 1 / 1 |  |
| `candidateId` | candidateId | VARCHAR(191) | FK → hr_candidates | 2 / 0 | "" ⇄ NULL |
| `adminStaffId` | adminStaffId | VARCHAR(191) | REF → staff | 5 / 0 |  |
| `source` | source | VARCHAR(191) |  | 5 / 0 |  |

### `documents` → `hr_employee_documents`

Primary key: `id` VARCHAR(191). Records: 185 in store, 153 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 185 / 153 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 185 / 153 |  |
| `type` | type | VARCHAR(191) |  | 185 / 153 |  |
| `number` | number | VARCHAR(191) |  | 185 / 153 |  |
| `fileName` | fileName | VARCHAR(191) |  | 185 / 153 |  |
| `status` | status | VARCHAR(191) | IDX | 185 / 153 |  |
| `verifiedBy` | verifiedBy | VARCHAR(191) |  | 154 / 153 |  |
| `verifiedAt` | verifiedAt | DATETIME(3) |  | 154 / 153 | "" ⇄ NULL |
| `remarks` | remarks | TEXT |  | 185 / 153 |  |
| `uploadedAt` | uploadedAt | DATETIME(3) |  | 185 / 153 | "" ⇄ NULL |
| `expiry` | expiry | DATE |  | 1 / 0 |  |

### `credentials` → `hr_credentials`

Primary key: `id` VARCHAR(191). Records: 7 in store, 7 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 7 / 7 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 7 / 7 |  |
| `kind` | kind | VARCHAR(191) |  | 7 / 7 |  |
| `authority` | authority | VARCHAR(191) |  | 7 / 7 |  |
| `number` | number | VARCHAR(191) |  | 7 / 7 |  |
| `issued` | issued | DATE |  | 7 / 7 |  |
| `expiry` | expiry | DATE |  | 7 / 7 | "" ⇄ NULL |
| `status` | status | VARCHAR(191) | IDX | 7 / 7 |  |
| `verified` | verified | TINYINT(1) |  | 7 / 7 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 7 / 7 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 7 / 7 |  |
| `log` | record_logs.(one row per entry) |  |  | 7 / 7 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `onboarding` → `hr_onboarding`

Primary key: `id` VARCHAR(191). Records: 25 in store, 24 in live-copy. Also writes to: `hr_onboarding_items`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 25 / 24 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 25 / 24 |  |
| `status` | status | VARCHAR(191) | IDX | 25 / 24 |  |
| `items` | hr_onboarding_items.(one row per element) |  |  | 25 / 24 | seq = array position |
| `items[].key` | hr_onboarding_items.key | VARCHAR(191) |  | 175 / 168 |  |
| `items[].label` | hr_onboarding_items.label | VARCHAR(191) |  | 175 / 168 |  |
| `items[].done` | hr_onboarding_items.done | TINYINT(1) |  | 175 / 168 |  |
| `items[].doneBy` | hr_onboarding_items.doneBy | VARCHAR(191) |  | 175 / 168 |  |
| `items[].doneAt` | hr_onboarding_items.doneAt | DATETIME(3) |  | 175 / 168 | "" ⇄ NULL |
| `completedAt` | completedAt | DATETIME(3) |  | 23 / 24 | "" ⇄ NULL |
| `log` | record_logs.(one row per entry) |  |  | 25 / 24 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `assignments` → `hr_assignments`

Primary key: `id` VARCHAR(191). Records: 34 in store, 24 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 34 / 24 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 34 / 24 |  |
| `effectiveFrom` | effectiveFrom | DATE |  | 34 / 24 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → hr_departments | 34 / 24 |  |
| `designationId` | designationId | VARCHAR(191) | FK → hr_designations | 34 / 24 |  |
| `reportingToId` | reportingToId | VARCHAR(191) | FK → hr_employees | 34 / 24 | "" ⇄ NULL |
| `reason` | reason | TEXT |  | 34 / 24 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 34 / 24 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 34 / 24 |  |

### `rosters` → `hr_rosters`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `hr_rosters_week_off`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 1 / 0 |  |
| `from` | from | DATE |  | 1 / 0 |  |
| `to` | to | DATE |  | 1 / 0 |  |
| `shiftId` | shiftId | VARCHAR(191) | FK → hr_shifts | 1 / 0 |  |
| `weekOff` | hr_rosters_week_off.(one row per element) |  |  | 1 / 0 | seq = array position |
| `weekOff[]` | hr_rosters_week_off.value | INT |  | 2 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |

### `attendance` → `hr_attendance`

Primary key: `id` VARCHAR(191). Records: 1177 in store, 1868 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1177 / 1868 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 1177 / 1868 |  |
| `date` | date | DATE | IDX | 1177 / 1868 |  |
| `status` | status | VARCHAR(191) | IDX | 1177 / 1868 |  |
| `inTime` | inTime | CHAR(5) |  | 1177 / 1868 |  |
| `outTime` | outTime | CHAR(5) |  | 1177 / 1868 |  |
| `remarks` | remarks | TEXT |  | 1177 / 1868 |  |
| `markedBy` | markedBy | VARCHAR(191) |  | 1177 / 1868 |  |
| `markedAt` | markedAt | DATETIME(3) |  | 1177 / 1868 |  |

### `locks` → `hr_attendance_locks`

Primary key: `id` VARCHAR(191). Records: 2 in store, 3 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 3 |  |
| `month` | month | CHAR(7) | IDX | 2 / 3 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 3 |  |
| `lockedBy` | lockedBy | VARCHAR(191) |  | 2 / 3 |  |
| `lockedAt` | lockedAt | DATETIME(3) |  | 2 / 3 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 3 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `leaves` → `hr_leaves`

Primary key: `id` VARCHAR(191). Records: 3 in store, 10 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 3 / 10 |  |
| `no` | no | VARCHAR(191) | UQ | 3 / 10 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 3 / 10 |  |
| `typeId` | typeId | VARCHAR(191) | FK → hr_leave_types | 3 / 10 |  |
| `from` | from | DATE |  | 3 / 10 |  |
| `to` | to | DATE |  | 3 / 10 |  |
| `half` | half | TINYINT(1) |  | 3 / 10 |  |
| `days` | days | DECIMAL(8,2) |  | 3 / 10 |  |
| `reason` | reason | TEXT |  | 3 / 10 |  |
| `contact` | contact | VARCHAR(191) |  | 3 / 10 |  |
| `status` | status | VARCHAR(191) | IDX | 3 / 10 |  |
| `appliedAt` | appliedAt | DATETIME(3) |  | 3 / 10 |  |
| `appliedBy` | appliedBy | VARCHAR(191) |  | 3 / 10 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 2 / 9 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 2 / 9 |  |
| `log` | record_logs.(one row per entry) |  |  | 3 / 10 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 2 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 2 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 2 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 2 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 2 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 1 / 0 |  |

### `declarations` → `hr_tax_declarations`

Primary key: `id` VARCHAR(191). Records: 2 in store, 2 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 2 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 2 / 2 |  |
| `fy` | fy | VARCHAR(191) |  | 2 / 2 |  |
| `regime` | regime | VARCHAR(191) |  | 2 / 2 |  |
| `rentPaid` | rentPaid | DECIMAL(14,2) |  | 2 / 2 |  |
| `metroCity` | metroCity | TINYINT(1) |  | 2 / 2 |  |
| `landlordPan` | landlordPan | VARCHAR(191) |  | 2 / 2 |  |
| `sec80C` | (flattened: sec80C_*) |  |  | 2 / 2 | NULL columns when the object is absent |
| `sec80C.ppf` | sec80C_ppf | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.elss` | sec80C_elss | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.lic` | sec80C_lic | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.nsc` | sec80C_nsc | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.tuition` | sec80C_tuition | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.homeLoanPrincipal` | sec80C_homeLoanPrincipal | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80C.other` | sec80C_other | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80D` | (flattened: sec80D_*) |  |  | 2 / 2 | NULL columns when the object is absent |
| `sec80D.self` | sec80D_self | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80D.selfSenior` | sec80D_selfSenior | TINYINT(1) |  | 2 / 2 |  |
| `sec80D.parents` | sec80D_parents | DECIMAL(14,2) |  | 2 / 2 |  |
| `sec80D.parentsSenior` | sec80D_parentsSenior | TINYINT(1) |  | 2 / 2 |  |
| `sec80CCD1B` | sec80CCD1B | DECIMAL(14,2) |  | 2 / 2 |  |
| `employerNps` | employerNps | DECIMAL(14,2) |  | 2 / 2 |  |
| `homeLoanInterest` | homeLoanInterest | DECIMAL(14,2) |  | 2 / 2 |  |
| `eduLoanInterest` | eduLoanInterest | DECIMAL(14,2) |  | 2 / 2 |  |
| `otherIncome` | otherIncome | DECIMAL(14,2) |  | 2 / 2 |  |
| `prevIncome` | prevIncome | DECIMAL(14,2) |  | 2 / 2 |  |
| `prevTds` | prevTds | DECIMAL(14,2) |  | 2 / 2 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 2 |  |
| `submittedAt` | submittedAt | DATETIME(3) |  | 2 / 2 |  |
| `verifiedBy` | verifiedBy | VARCHAR(191) |  | 2 / 1 |  |
| `verifiedAt` | verifiedAt | DATETIME(3) |  | 2 / 1 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 2 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 1 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 1 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 1 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 1 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 1 / 0 |  |
| `verifyRemarks` | verifyRemarks | TEXT |  | 1 / 0 |  |

### `payAssign` → `hr_salary_assignments`

Primary key: `id` VARCHAR(191). Records: 26 in store, 24 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 26 / 24 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 26 / 24 |  |
| `structureId` | structureId | VARCHAR(191) | FK → hr_salary_structures | 26 / 24 |  |
| `monthlyGross` | monthlyGross | DECIMAL(14,2) |  | 26 / 24 |  |
| `effectiveFrom` | effectiveFrom | DATE |  | 26 / 24 |  |
| `pfApplicable` | pfApplicable | TINYINT(1) |  | 26 / 24 |  |
| `pfOnActualWage` | pfOnActualWage | TINYINT(1) |  | 26 / 24 |  |
| `vpfPct` | vpfPct | DECIMAL(14,4) |  | 26 / 24 |  |
| `esiApplicable` | esiApplicable | TINYINT(1) |  | 26 / 24 |  |
| `disabled` | disabled | TINYINT(1) |  | 26 / 24 |  |
| `ptState` | ptState | VARCHAR(191) |  | 26 / 24 |  |
| `lwfState` | lwfState | VARCHAR(191) |  | 26 / 24 |  |
| `uan` | uan | VARCHAR(191) |  | 26 / 24 |  |
| `esiNo` | esiNo | VARCHAR(191) |  | 26 / 24 |  |
| `pan` | pan | VARCHAR(191) |  | 26 / 24 |  |
| `bankName` | bankName | VARCHAR(191) |  | 26 / 24 |  |
| `accountNo` | accountNo | VARCHAR(191) |  | 26 / 24 |  |
| `ifsc` | ifsc | VARCHAR(191) |  | 26 / 24 |  |
| `holder` | holder | VARCHAR(191) |  | 26 / 24 |  |
| `status` | status | VARCHAR(191) | IDX | 26 / 24 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 26 / 24 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 26 / 24 |  |
| `log` | record_logs.(one row per entry) |  |  | 26 / 24 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 3 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 3 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 3 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 3 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 3 / 0 |  |
| `epsStatus` | epsStatus | VARCHAR(191) |  | 26 / 24 |  |
| `pfMembershipDate` | pfMembershipDate | DATE |  | 26 / 24 | "" ⇄ NULL |
| `prevPfMember` | prevPfMember | TINYINT(1) |  | 26 / 24 |  |
| `epsEligibleFrom` | epsEligibleFrom | VARCHAR(191) |  | 26 / 24 |  |
| `endsOn` | endsOn | DATE |  | 1 / 0 |  |

### `runs` → `hr_payroll_runs`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `hr_payroll_lines`, `hr_payroll_line_earnings`, `hr_payroll_line_tax_deductions`, `hr_payroll_line_deductions`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `month` | month | CHAR(7) | IDX | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `lines` | hr_payroll_lines.(one row per element) |  |  | 1 / 0 | seq = array position |
| `lines[].employeeId` | hr_payroll_lines.employeeId | VARCHAR(191) | FK → hr_employees | 23 / 0 |  |
| `lines[].code` | hr_payroll_lines.code | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].name` | hr_payroll_lines.name | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].assignmentId` | hr_payroll_lines.assignmentId | VARCHAR(191) | FK → hr_salary_assignments | 23 / 0 |  |
| `lines[].structureId` | hr_payroll_lines.structureId | VARCHAR(191) | FK → hr_salary_structures | 23 / 0 |  |
| `lines[].monthlyGross` | hr_payroll_lines.monthlyGross | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].monthDays` | hr_payroll_lines.monthDays | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].paidDays` | hr_payroll_lines.paidDays | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].lopDays` | hr_payroll_lines.lopDays | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance` | hr_payroll_lines.(flattened: attendance_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].attendance.present` | hr_payroll_lines.attendance_present | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.absent` | hr_payroll_lines.attendance_absent | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.half` | hr_payroll_lines.attendance_half | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.leave` | hr_payroll_lines.attendance_leave | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.lwp` | hr_payroll_lines.attendance_lwp | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.holiday` | hr_payroll_lines.attendance_holiday | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].attendance.weekOff` | hr_payroll_lines.attendance_weekOff | DECIMAL(8,2) |  | 23 / 0 |  |
| `lines[].earnings` | hr_payroll_line_earnings.(one row per element) |  |  | 23 / 0 | seq = array position |
| `lines[].earnings[].code` | hr_payroll_line_earnings.code | VARCHAR(191) |  | 84 / 0 |  |
| `lines[].earnings[].name` | hr_payroll_line_earnings.name | VARCHAR(191) |  | 84 / 0 |  |
| `lines[].earnings[].amount` | hr_payroll_line_earnings.amount | DECIMAL(14,2) |  | 84 / 0 |  |
| `lines[].earnings[].pfWage` | hr_payroll_line_earnings.pfWage | TINYINT(1) |  | 84 / 0 |  |
| `lines[].earnings[].full` | hr_payroll_line_earnings.full | DECIMAL(14,2) |  | 84 / 0 |  |
| `lines[].otherEarning` | hr_payroll_lines.otherEarning | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].grossEarned` | hr_payroll_lines.grossEarned | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf` | hr_payroll_lines.(flattened: epf_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].epf.applicable` | hr_payroll_lines.epf_applicable | TINYINT(1) |  | 23 / 0 |  |
| `lines[].epf.pfWage` | hr_payroll_lines.epf_pfWage | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.epfWage` | hr_payroll_lines.epf_epfWage | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.epsWage` | hr_payroll_lines.epf_epsWage | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.edliWage` | hr_payroll_lines.epf_edliWage | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.employee` | hr_payroll_lines.epf_employee | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.vpf` | hr_payroll_lines.epf_vpf | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.eps` | hr_payroll_lines.epf_eps | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.epfEr` | hr_payroll_lines.epf_epfEr | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.edli` | hr_payroll_lines.epf_edli | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.admin` | hr_payroll_lines.epf_admin | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.employerTotal` | hr_payroll_lines.epf_employerTotal | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].epf.epsStatus` | hr_payroll_lines.epf_epsStatus | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].esi` | hr_payroll_lines.(flattened: esi_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].esi.applicable` | hr_payroll_lines.esi_applicable | TINYINT(1) |  | 23 / 0 |  |
| `lines[].esi.wages` | hr_payroll_lines.esi_wages | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].esi.employee` | hr_payroll_lines.esi_employee | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].esi.employer` | hr_payroll_lines.esi_employer | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].pt` | hr_payroll_lines.pt | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].lwf` | hr_payroll_lines.(flattened: lwf_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].lwf.employee` | hr_payroll_lines.lwf_employee | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].lwf.employer` | hr_payroll_lines.lwf_employer | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax` | hr_payroll_lines.(flattened: tax_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].tax.regime` | hr_payroll_lines.tax_regime | VARCHAR(191) |  | 23 / 0 |  |
| `lines[].tax.projectedGross` | hr_payroll_lines.tax_projectedGross | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.standardDeduction` | hr_payroll_lines.tax_standardDeduction | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.deductions` | hr_payroll_line_tax_deductions.(one row per object key) |  |  | 23 / 0 |  |
| `lines[].tax.deductions.Employer NPS (80CCD(2))` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 23 / 0 | key text → name |
| `lines[].tax.deductions.80C (incl. EPF)` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.80CCD(1B) NPS` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.80D medical insurance` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.Home loan interest (24b)` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.Education loan interest (80E)` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.HRA exemption` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.deductions.Professional Tax` | hr_payroll_line_tax_deductions.amount | DECIMAL(14,2) |  | 1 / 0 | key text → name |
| `lines[].tax.taxable` | hr_payroll_lines.tax_taxable | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.slabTax` | hr_payroll_lines.tax_slabTax | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.rebate` | hr_payroll_lines.tax_rebate | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.surcharge` | hr_payroll_lines.tax_surcharge | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.cess` | hr_payroll_lines.tax_cess | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.total` | hr_payroll_lines.tax_total | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.taxPaid` | hr_payroll_lines.tax_taxPaid | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].tax.monthsLeft` | hr_payroll_lines.tax_monthsLeft | INT |  | 23 / 0 |  |
| `lines[].tax.tds` | hr_payroll_lines.tax_tds | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].deductions` | hr_payroll_line_deductions.(one row per element) |  |  | 23 / 0 | seq = array position |
| `lines[].deductions[].code` | hr_payroll_line_deductions.code | VARCHAR(191) |  | 53 / 0 |  |
| `lines[].deductions[].name` | hr_payroll_line_deductions.name | VARCHAR(191) |  | 53 / 0 |  |
| `lines[].deductions[].amount` | hr_payroll_line_deductions.amount | DECIMAL(14,2) |  | 53 / 0 |  |
| `lines[].otherDeduction` | hr_payroll_lines.otherDeduction | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].totalDeductions` | hr_payroll_lines.totalDeductions | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].net` | hr_payroll_lines.net | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].employerEpf` | hr_payroll_lines.employerEpf | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].employerEsi` | hr_payroll_lines.employerEsi | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].employerLwf` | hr_payroll_lines.employerLwf | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].employerCost` | hr_payroll_lines.employerCost | DECIMAL(14,2) |  | 23 / 0 |  |
| `lines[].adj` | hr_payroll_lines.(flattened: adj_*) |  |  | 23 / 0 | NULL columns when the object is absent |
| `lines[].adj.otherEarning` | hr_payroll_lines.adj_otherEarning | DECIMAL(14,2) |  | code only |  |
| `lines[].adj.otherDeduction` | hr_payroll_lines.adj_otherDeduction | DECIMAL(14,2) |  | code only |  |
| `lines[].adj.remarks` | hr_payroll_lines.adj_remarks | TEXT |  | code only |  |
| `lines[].skipped` | hr_payroll_lines.skipped | TINYINT(1) |  | 23 / 0 |  |
| `lines[].skipReason` | hr_payroll_lines.skipReason | TEXT |  | code only |  |
| `totals` | (flattened: totals_*) |  |  | 1 / 0 | NULL columns when the object is absent |
| `totals.employees` | totals_employees | INT |  | 1 / 0 |  |
| `totals.skipped` | totals_skipped | INT |  | 1 / 0 |  |
| `totals.gross` | totals_gross | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.epfEe` | totals_epfEe | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.epfEr` | totals_epfEr | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.esiEe` | totals_esiEe | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.esiEr` | totals_esiEr | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.pt` | totals_pt | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.lwfEe` | totals_lwfEe | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.lwfEr` | totals_lwfEr | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.tds` | totals_tds | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.otherDed` | totals_otherDed | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.deductions` | totals_deductions | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.net` | totals_net | DECIMAL(14,2) |  | 1 / 0 |  |
| `totals.cost` | totals_cost | DECIMAL(14,2) |  | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 4 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 4 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 4 / 0 |  |
| `calculatedAt` | calculatedAt | DATETIME(3) |  | 1 / 0 |  |
| `calculatedBy` | calculatedBy | VARCHAR(191) |  | 1 / 0 |  |

### `cycles` → `hr_review_cycles`

Primary key: `id` VARCHAR(191). Records: 1 in store, 1 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 1 |  |
| `name` | name | VARCHAR(191) |  | 1 / 1 |  |
| `from` | from | DATE |  | 1 / 1 |  |
| `to` | to | DATE |  | 1 / 1 |  |
| `scale` | scale | INT |  | 1 / 1 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 1 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 1 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 1 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 1 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 1 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 1 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 1 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 1 / 0 |  |

### `reviews` → `hr_reviews`

Primary key: `id` VARCHAR(191). Records: 27 in store, 6 in live-copy. Also writes to: `hr_reviews_goals`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 27 / 6 |  |
| `cycleId` | cycleId | VARCHAR(191) | FK → hr_review_cycles | 27 / 6 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 27 / 6 |  |
| `goals` | hr_reviews_goals.(one row per element) |  |  | 27 / 6 | seq = array position |
| `goals[].title` | hr_reviews_goals.title | VARCHAR(191) |  | 81 / 18 |  |
| `goals[].weight` | hr_reviews_goals.weight | DECIMAL(10,2) |  | 81 / 18 |  |
| `selfRating` | selfRating | DECIMAL(10,2) |  | 27 / 6 | text or number in JSON; "" ⇄ NULL |
| `selfComments` | selfComments | TEXT |  | 27 / 6 |  |
| `managerRating` | managerRating | DECIMAL(10,2) |  | 27 / 6 | text or number in JSON; "" ⇄ NULL |
| `managerComments` | managerComments | TEXT |  | 27 / 6 |  |
| `status` | status | VARCHAR(191) | IDX | 27 / 6 |  |
| `log` | record_logs.(one row per entry) |  |  | 27 / 6 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `compliance` → `hr_compliance`

Primary key: `id` VARCHAR(191). Records: 6 in store, 6 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 6 |  |
| `title` | title | VARCHAR(191) |  | 6 / 6 |  |
| `category` | category | VARCHAR(191) |  | 6 / 6 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 6 / 6 | "" ⇄ NULL |
| `dueDate` | dueDate | DATE |  | 6 / 6 |  |
| `completedOn` | completedOn | DATE |  | 6 / 6 | "" ⇄ NULL |
| `status` | status | VARCHAR(191) | IDX | 6 / 6 |  |
| `evidence` | evidence | TEXT |  | 6 / 6 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 6 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 6 / 6 |  |
| `log` | record_logs.(one row per entry) |  |  | 6 / 6 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `exits` → `hr_exits`

Primary key: `id` VARCHAR(191). Records: 2 in store, 1 in live-copy. Also writes to: `hr_exits_clearances`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 1 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 1 |  |
| `employeeId` | employeeId | VARCHAR(191) | FK → hr_employees | 2 / 1 |  |
| `type` | type | VARCHAR(191) |  | 2 / 1 |  |
| `resignDate` | resignDate | DATE |  | 2 / 1 |  |
| `noticeDays` | noticeDays | INT |  | 2 / 1 |  |
| `lastWorkingDay` | lastWorkingDay | DATE |  | 2 / 1 |  |
| `reason` | reason | TEXT |  | 2 / 1 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 1 |  |
| `approvedBy` | approvedBy | VARCHAR(191) |  | 2 / 1 |  |
| `approvedAt` | approvedAt | DATETIME(3) |  | 2 / 1 |  |
| `clearances` | hr_exits_clearances.(one row per element) |  |  | 2 / 1 | seq = array position |
| `clearances[].dept` | hr_exits_clearances.dept | VARCHAR(191) |  | 10 / 5 |  |
| `clearances[].status` | hr_exits_clearances.status | VARCHAR(191) |  | 10 / 5 |  |
| `clearances[].by` | hr_exits_clearances.by | VARCHAR(191) |  | 10 / 5 |  |
| `clearances[].at` | hr_exits_clearances.at | DATETIME(3) |  | 10 / 5 | "" ⇄ NULL |
| `clearances[].remarks` | hr_exits_clearances.remarks | TEXT |  | 10 / 5 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 2 / 1 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 1 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 1 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 4 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 4 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 4 / 0 |  |
| `settlement` | (flattened: settlement_*) |  |  | 1 / 0 | NULL columns when the object is absent |
| `settlement.gross` | settlement_gross | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.salary` | settlement_salary | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.encash` | settlement_encash | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.elDays` | settlement_elDays | DECIMAL(8,2) |  | 1 / 0 |  |
| `settlement.gratuity` | settlement_gratuity | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.years` | settlement_years | DECIMAL(8,2) |  | 1 / 0 |  |
| `settlement.bonus` | settlement_bonus | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.shortfall` | settlement_shortfall | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.recovery` | settlement_recovery | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.earnings` | settlement_earnings | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.deductions` | settlement_deductions | DECIMAL(14,2) |  | 1 / 0 |  |
| `settlement.net` | settlement_net | DECIMAL(14,2) |  | 1 / 0 |  |
| `completedAt` | completedAt | DATETIME(3) |  | 1 / 0 |  |
| `completedBy` | completedBy | VARCHAR(191) |  | 1 / 0 |  |
| `noticeShortfall` | noticeShortfall | DECIMAL(14,2) |  | 1 / 0 |  |

### `history` → `hr_history`

Primary key: `id` VARCHAR(191). Records: 20 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 20 / 1 |  |
| `entity` | entity | VARCHAR(191) |  | 20 / 1 |  |
| `recordId` | recordId | VARCHAR(191) |  | 20 / 1 | polymorphic with entity; no FK |
| `action` | action | VARCHAR(191) |  | 20 / 1 |  |
| `note` | note | TEXT |  | 20 / 1 |  |
| `by` | by | VARCHAR(191) |  | 20 / 1 |  |
| `role` | role | VARCHAR(191) |  | 20 / 1 |  |
| `at` | at | DATETIME(3) | IDX | 20 / 1 |  |

### `weekRosters` → `hr_week_rosters`

Primary key: `id` VARCHAR(191). Records: 12 in store, 0 in live-copy. Also writes to: `hr_week_roster_cells`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 12 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 12 / 0 |  |
| `weekStart` | weekStart | DATE | IDX | 12 / 0 |  |
| `departmentId` | departmentId | VARCHAR(191) | FK → hr_departments | 12 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 12 / 0 |  |
| `cells` | hr_week_roster_cells.(one row per cell) |  |  | 12 / 0 |  |
| `cells.<key>` | hr_week_roster_cells.employeeId | VARCHAR(191) | PK, FK → hr_employees | 32 / 0 | object key |
| `cells.<key>[]` | hr_week_roster_cells.shiftId + isOff | VARCHAR(191) | FK → hr_shifts | 224 / 0 | "OFF" → isOff=1, shiftId NULL; array position → dayIndex |
| `copiedFrom` | copiedFrom | VARCHAR(191) |  | 12 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 12 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 12 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 12 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 23 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 23 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 23 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 23 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 23 / 0 |  |

### `counters` → `document_counters`

Records: 8 in store, 6 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `counters` | counterKey | VARCHAR(191) | PK | 1 / 1 | one row per key; module = 'hr' |
| `<key>` | value | INT |  | 8 / 6 | only ever increases |

### `settings` → `hr_settings`

Records: 6 in store, 6 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `settings` | section | JSON | PK | 1 / 1 | one row per section |
| `establishment` | data → $ | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.name` | data → $.name | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.pan` | data → $.pan | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.tan` | data → $.tan | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.pfCode` | data → $.pfCode | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.esiCode` | data → $.esiCode | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.address` | data → $.address | JSON |  | 1 / 1 | section = 'establishment' |
| `establishment.payDay` | data → $.payDay | JSON |  | 1 / 1 | section = 'establishment' |
| `epf` | data → $ | JSON |  | 1 / 1 | section = 'epf' |
| `epf.enabled` | data → $.enabled | JSON |  | 1 / 1 | section = 'epf' |
| `epf.employeePct` | data → $.employeePct | JSON |  | 1 / 1 | section = 'epf' |
| `epf.epsPct` | data → $.epsPct | JSON |  | 1 / 1 | section = 'epf' |
| `epf.edliPct` | data → $.edliPct | JSON |  | 1 / 1 | section = 'epf' |
| `epf.adminPct` | data → $.adminPct | JSON |  | 1 / 1 | section = 'epf' |
| `epf.wageCeiling` | data → $.wageCeiling | JSON |  | 1 / 1 | section = 'epf' |
| `epf.edliCeiling` | data → $.edliCeiling | JSON |  | 1 / 1 | section = 'epf' |
| `epf.epsCeiling` | data → $.epsCeiling | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings` | data → $.ceilings | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings[].from` | data → $.ceilings[].from | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings[].epf` | data → $.ceilings[].epf | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings[].eps` | data → $.ceilings[].eps | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings[].edli` | data → $.ceilings[].edli | JSON |  | 1 / 1 | section = 'epf' |
| `epf.ceilings[].note` | data → $.ceilings[].note | JSON |  | 1 / 1 | section = 'epf' |
| `esi` | data → $ | JSON |  | 1 / 1 | section = 'esi' |
| `esi.enabled` | data → $.enabled | JSON |  | 1 / 1 | section = 'esi' |
| `esi.employeePct` | data → $.employeePct | JSON |  | 1 / 1 | section = 'esi' |
| `esi.employerPct` | data → $.employerPct | JSON |  | 1 / 1 | section = 'esi' |
| `esi.wageCeiling` | data → $.wageCeiling | JSON |  | 1 / 1 | section = 'esi' |
| `esi.disabledCeiling` | data → $.disabledCeiling | JSON |  | 1 / 1 | section = 'esi' |
| `pt` | data → $ | JSON |  | 1 / 1 | section = 'pt' |
| `pt.enabled` | data → $.enabled | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states` | data → $.states | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Maharashtra` | data → $.states.Maharashtra | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Maharashtra.slabs` | data → $.states.Maharashtra.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Maharashtra.slabs[].gender` | data → $.states.Maharashtra.slabs[].gender | JSON |  | 5 / 5 | section = 'pt' |
| `pt.states.Maharashtra.slabs[].from` | data → $.states.Maharashtra.slabs[].from | JSON |  | 5 / 5 | section = 'pt' |
| `pt.states.Maharashtra.slabs[].to` | data → $.states.Maharashtra.slabs[].to | JSON |  | 5 / 5 | section = 'pt' |
| `pt.states.Maharashtra.slabs[].amount` | data → $.states.Maharashtra.slabs[].amount | JSON |  | 5 / 5 | section = 'pt' |
| `pt.states.Maharashtra.slabs[].feb` | data → $.states.Maharashtra.slabs[].feb | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Karnataka` | data → $.states.Karnataka | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Karnataka.slabs` | data → $.states.Karnataka.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Karnataka.slabs[].gender` | data → $.states.Karnataka.slabs[].gender | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Karnataka.slabs[].from` | data → $.states.Karnataka.slabs[].from | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Karnataka.slabs[].to` | data → $.states.Karnataka.slabs[].to | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Karnataka.slabs[].amount` | data → $.states.Karnataka.slabs[].amount | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Gujarat` | data → $.states.Gujarat | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Gujarat.slabs` | data → $.states.Gujarat.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Gujarat.slabs[].gender` | data → $.states.Gujarat.slabs[].gender | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Gujarat.slabs[].from` | data → $.states.Gujarat.slabs[].from | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Gujarat.slabs[].to` | data → $.states.Gujarat.slabs[].to | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Gujarat.slabs[].amount` | data → $.states.Gujarat.slabs[].amount | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Telangana` | data → $.states.Telangana | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Telangana.slabs` | data → $.states.Telangana.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Telangana.slabs[].gender` | data → $.states.Telangana.slabs[].gender | JSON |  | 3 / 3 | section = 'pt' |
| `pt.states.Telangana.slabs[].from` | data → $.states.Telangana.slabs[].from | JSON |  | 3 / 3 | section = 'pt' |
| `pt.states.Telangana.slabs[].to` | data → $.states.Telangana.slabs[].to | JSON |  | 3 / 3 | section = 'pt' |
| `pt.states.Telangana.slabs[].amount` | data → $.states.Telangana.slabs[].amount | JSON |  | 3 / 3 | section = 'pt' |
| `pt.states.Tamil Nadu` | data → $.states.Tamil Nadu | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Tamil Nadu.slabs` | data → $.states.Tamil Nadu.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Tamil Nadu.slabs[].gender` | data → $.states.Tamil Nadu.slabs[].gender | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Tamil Nadu.slabs[].from` | data → $.states.Tamil Nadu.slabs[].from | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Tamil Nadu.slabs[].to` | data → $.states.Tamil Nadu.slabs[].to | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Tamil Nadu.slabs[].amount` | data → $.states.Tamil Nadu.slabs[].amount | JSON |  | 2 / 2 | section = 'pt' |
| `pt.states.Not applicable` | data → $.states.Not applicable | JSON |  | 1 / 1 | section = 'pt' |
| `pt.states.Not applicable.slabs` | data → $.states.Not applicable.slabs | JSON |  | 1 / 1 | section = 'pt' |
| `lwf` | data → $ | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.enabled` | data → $.enabled | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states` | data → $.states | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Maharashtra` | data → $.states.Maharashtra | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Maharashtra.months` | data → $.states.Maharashtra.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Maharashtra.months[]` | data → $.states.Maharashtra.months[] | JSON |  | 2 / 2 | section = 'lwf' |
| `lwf.states.Maharashtra.employee` | data → $.states.Maharashtra.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Maharashtra.employer` | data → $.states.Maharashtra.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Karnataka` | data → $.states.Karnataka | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Karnataka.months` | data → $.states.Karnataka.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Karnataka.months[]` | data → $.states.Karnataka.months[] | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Karnataka.employee` | data → $.states.Karnataka.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Karnataka.employer` | data → $.states.Karnataka.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Gujarat` | data → $.states.Gujarat | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Gujarat.months` | data → $.states.Gujarat.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Gujarat.months[]` | data → $.states.Gujarat.months[] | JSON |  | 2 / 2 | section = 'lwf' |
| `lwf.states.Gujarat.employee` | data → $.states.Gujarat.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Gujarat.employer` | data → $.states.Gujarat.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Telangana` | data → $.states.Telangana | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Telangana.months` | data → $.states.Telangana.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Telangana.months[]` | data → $.states.Telangana.months[] | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Telangana.employee` | data → $.states.Telangana.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Telangana.employer` | data → $.states.Telangana.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Tamil Nadu` | data → $.states.Tamil Nadu | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Tamil Nadu.months` | data → $.states.Tamil Nadu.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Tamil Nadu.months[]` | data → $.states.Tamil Nadu.months[] | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Tamil Nadu.employee` | data → $.states.Tamil Nadu.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Tamil Nadu.employer` | data → $.states.Tamil Nadu.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Not applicable` | data → $.states.Not applicable | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Not applicable.months` | data → $.states.Not applicable.months | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Not applicable.employee` | data → $.states.Not applicable.employee | JSON |  | 1 / 1 | section = 'lwf' |
| `lwf.states.Not applicable.employer` | data → $.states.Not applicable.employer | JSON |  | 1 / 1 | section = 'lwf' |
| `tds` | data → $ | JSON |  | 1 / 1 | section = 'tds' |
| `tds.cess` | data → $.cess | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new` | data → $.new | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.std` | data → $.new.std | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.slabs` | data → $.new.slabs | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.slabs[]` | data → $.new.slabs[] | JSON |  | 7 / 7 | section = 'tds' |
| `tds.new.slabs[][]` | data → $.new.slabs[][] | JSON |  | 21 / 21 | section = 'tds' |
| `tds.new.rebateLimit` | data → $.new.rebateLimit | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.rebateMax` | data → $.new.rebateMax | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.surcharge` | data → $.new.surcharge | JSON |  | 1 / 1 | section = 'tds' |
| `tds.new.surcharge[]` | data → $.new.surcharge[] | JSON |  | 3 / 3 | section = 'tds' |
| `tds.new.surcharge[][]` | data → $.new.surcharge[][] | JSON |  | 6 / 6 | section = 'tds' |
| `tds.old` | data → $.old | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.std` | data → $.old.std | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.slabs` | data → $.old.slabs | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.slabs[]` | data → $.old.slabs[] | JSON |  | 4 / 4 | section = 'tds' |
| `tds.old.slabs[][]` | data → $.old.slabs[][] | JSON |  | 12 / 12 | section = 'tds' |
| `tds.old.rebateLimit` | data → $.old.rebateLimit | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.rebateMax` | data → $.old.rebateMax | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.surcharge` | data → $.old.surcharge | JSON |  | 1 / 1 | section = 'tds' |
| `tds.old.surcharge[]` | data → $.old.surcharge[] | JSON |  | 4 / 4 | section = 'tds' |
| `tds.old.surcharge[][]` | data → $.old.surcharge[][] | JSON |  | 8 / 8 | section = 'tds' |
| `tds.limits` | data → $.limits | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.c80` | data → $.limits.c80 | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.nps1b` | data → $.limits.nps1b | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.dSelf` | data → $.limits.dSelf | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.dSelfSenior` | data → $.limits.dSelfSenior | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.dParents` | data → $.limits.dParents | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.dParentsSenior` | data → $.limits.dParentsSenior | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.homeLoan` | data → $.limits.homeLoan | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.hraMetro` | data → $.limits.hraMetro | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.hraNonMetro` | data → $.limits.hraNonMetro | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.npsEmployerNew` | data → $.limits.npsEmployerNew | JSON |  | 1 / 1 | section = 'tds' |
| `tds.limits.npsEmployerOld` | data → $.limits.npsEmployerOld | JSON |  | 1 / 1 | section = 'tds' |

## Inventory and procurement (`inventory.json`)

### `categories` → `inventory_categories`

Primary key: `id` VARCHAR(191). Records: 11 in store, 11 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 11 / 11 |  |
| `code` | code | VARCHAR(191) |  | 11 / 11 |  |
| `name` | name | VARCHAR(191) |  | 11 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 11 / 11 |  |
| `description` | description | TEXT |  | 0 / 11 |  |

### `manufacturers` → `inventory_manufacturers`

Primary key: `id` VARCHAR(191). Records: 12 in store, 11 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 12 / 11 |  |
| `code` | code | VARCHAR(191) |  | 12 / 11 |  |
| `name` | name | VARCHAR(191) |  | 12 / 11 |  |
| `country` | country | VARCHAR(191) |  | 12 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 12 / 11 |  |

### `brands` → `inventory_brands`

Primary key: `id` VARCHAR(191). Records: 15 in store, 15 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 15 / 15 |  |
| `name` | name | VARCHAR(191) |  | 15 / 15 |  |
| `manufacturerId` | manufacturerId | VARCHAR(191) | FK → inventory_manufacturers | 15 / 15 |  |
| `status` | status | VARCHAR(191) | IDX | 15 / 15 |  |

### `units` → `inventory_units`

Primary key: `id` VARCHAR(191). Records: 13 in store, 13 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 13 / 13 |  |
| `name` | name | VARCHAR(191) |  | 13 / 13 |  |
| `code` | code | VARCHAR(191) |  | 13 / 13 |  |
| `status` | status | VARCHAR(191) | IDX | 13 / 13 |  |

### `items` → `inventory_items`

Primary key: `id` VARCHAR(191). Records: 40 in store, 17 in live-copy. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 40 / 17 |  |
| `code` | code | VARCHAR(191) | UQ | 40 / 17 |  |
| `name` | name | VARCHAR(191) |  | 40 / 17 |  |
| `categoryId` | categoryId | VARCHAR(191) | FK → inventory_categories | 40 / 17 |  |
| `itemType` | itemType | VARCHAR(191) |  | 40 / 17 |  |
| `genericName` | genericName | VARCHAR(191) |  | 40 / 17 |  |
| `manufacturerId` | manufacturerId | VARCHAR(191) | FK → inventory_manufacturers | 40 / 17 | "" ⇄ NULL |
| `brandId` | brandId | VARCHAR(191) | FK → inventory_brands | 40 / 17 | "" ⇄ NULL |
| `unitId` | unitId | VARCHAR(191) | FK → inventory_units | 40 / 17 |  |
| `packSize` | packSize | DECIMAL(14,4) |  | 40 / 17 |  |
| `hsnCode` | hsnCode | VARCHAR(191) |  | 40 / 17 |  |
| `gstRate` | gstRate | DECIMAL(14,4) |  | 40 / 17 |  |
| `minStock` | minStock | DECIMAL(14,4) |  | 40 / 17 | reuses existing column |
| `maxStock` | maximumLevel | DECIMAL(14,4) |  | 40 / 17 | reuses existing column |
| `reorderLevel` | reorderLevel | DECIMAL(14,4) |  | 40 / 17 |  |
| `barcode` | barcode | VARCHAR(191) |  | 40 / 17 |  |
| `status` | status | VARCHAR(191) | IDX | 40 / 17 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 40 / 17 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 40 / 17 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 40 / 17 |  |

### `history` → `inventory_history`

Primary key: `id` VARCHAR(191). Records: 41 in store, 18 in live-copy. Also writes to: `inventory_history_changes`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 41 / 18 |  |
| `entity` | entity | VARCHAR(191) |  | 41 / 18 |  |
| `recordId` | recordId | VARCHAR(191) |  | 41 / 18 | polymorphic with entity; no FK |
| `action` | action | VARCHAR(191) |  | 41 / 18 |  |
| `changes` | inventory_history_changes.(one row per element) |  |  | 41 / 18 | seq = array position |
| `changes[].field` | inventory_history_changes.field | VARCHAR(191) |  | 2 / 1 |  |
| `changes[].label` | inventory_history_changes.label | VARCHAR(191) |  | 2 / 1 |  |
| `changes[].from` | inventory_history_changes.from | VARCHAR(191) |  | 2 / 1 |  |
| `changes[].to` | inventory_history_changes.to | VARCHAR(191) |  | 2 / 1 |  |
| `note` | note | TEXT |  | 41 / 18 |  |
| `by` | by | VARCHAR(191) |  | 41 / 18 |  |
| `role` | role | VARCHAR(191) |  | 41 / 18 |  |
| `at` | at | DATETIME(3) | IDX | 41 / 18 |  |

### `vendors` → `suppliers`

Primary key: `id` VARCHAR(191). Records: 6 in store, 6 in live-copy. Also writes to: `suppliers_documents`, `record_logs`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 6 |  |
| `code` | code | VARCHAR(191) | UQ | 6 / 6 |  |
| `name` | name | VARCHAR(191) |  | 6 / 6 |  |
| `vendorType` | category | VARCHAR(191) |  | 6 / 6 | reuses existing column |
| `contactPerson` | contactPerson | VARCHAR(191) |  | 6 / 6 |  |
| `mobile` | phone | VARCHAR(191) |  | 6 / 6 | reuses existing column |
| `email` | email | VARCHAR(191) |  | 6 / 6 |  |
| `gstin` | gstin | VARCHAR(191) |  | 6 / 6 |  |
| `pan` | pan | VARCHAR(191) |  | 6 / 6 |  |
| `address` | address | TEXT |  | 6 / 6 |  |
| `city` | city | VARCHAR(191) |  | 6 / 6 |  |
| `state` | state | VARCHAR(191) |  | 6 / 6 |  |
| `pincode` | pincode | VARCHAR(191) |  | 6 / 6 |  |
| `bankName` | bankName | VARCHAR(191) |  | 6 / 6 |  |
| `accountNo` | accountNo | VARCHAR(191) |  | 6 / 6 |  |
| `ifsc` | ifsc | VARCHAR(191) |  | 6 / 6 |  |
| `accountHolder` | accountHolder | VARCHAR(191) |  | 6 / 6 |  |
| `paymentTerms` | paymentTerms | TEXT |  | 6 / 6 |  |
| `creditDays` | creditDays | INT |  | 6 / 6 |  |
| `approval` | approval | VARCHAR(191) |  | 6 / 6 |  |
| `rating` | rating | DECIMAL(10,2) |  | 6 / 6 |  |
| `status` | status | VARCHAR(191) | IDX | 6 / 6 |  |
| `documents` | suppliers_documents.(one row per element) |  |  | 6 / 6 | seq = array position |
| `documents[].type` | suppliers_documents.type | VARCHAR(191) |  | 11 / 11 |  |
| `documents[].number` | suppliers_documents.number | VARCHAR(191) |  | 11 / 11 |  |
| `documents[].validTill` | suppliers_documents.validTill | DATE |  | 11 / 11 | "" ⇄ NULL |
| `documents[].fileName` | suppliers_documents.fileName | VARCHAR(191) |  | 11 / 11 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 6 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 6 / 6 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 6 / 6 |  |
| `approvedBy` | approvedBy | VARCHAR(191) |  | 6 / 6 |  |
| `approvedAt` | approvedAt | DATETIME(3) |  | 6 / 6 | "" ⇄ NULL |
| `log` | record_logs.(one row per entry) |  |  | 6 / 6 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 6 / 6 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 6 / 6 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 6 / 6 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 6 / 6 |  |
| `log[].note` | record_logs.note | TEXT |  | 6 / 6 |  |

### `warehouses` → `warehouses`

Primary key: `id` VARCHAR(191). Records: 5 in store, 5 in live-copy. Also writes to: `warehouses_locations`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 5 / 5 |  |
| `code` | code | VARCHAR(191) | UQ | 5 / 5 |  |
| `name` | name | VARCHAR(191) |  | 5 / 5 |  |
| `type` | type | VARCHAR(191) |  | 5 / 5 |  |
| `department` | department | VARCHAR(191) |  | 5 / 5 |  |
| `address` | address | TEXT |  | 5 / 5 |  |
| `incharge` | incharge | VARCHAR(191) |  | 5 / 5 |  |
| `phone` | phone | VARCHAR(191) |  | 5 / 5 |  |
| `isMain` | isMain | VARCHAR(191) |  | 5 / 5 |  |
| `locations` | warehouses_locations.(one row per element) |  |  | 5 / 5 | seq = array position |
| `locations[].code` | warehouses_locations.code | VARCHAR(191) |  | 11 / 11 |  |
| `locations[].description` | warehouses_locations.description | TEXT |  | 11 / 11 |  |
| `status` | status | VARCHAR(191) | IDX | 5 / 5 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 5 / 5 |  |
| `updatedAt` | updatedAt | DATETIME(3) |  | 5 / 5 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 5 / 5 |  |

### `budgets` → `department_budgets`

Primary key: `id` VARCHAR(191). Records: 10 in store, 10 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 10 / 10 |  |
| `department` | department | VARCHAR(191) |  | 10 / 10 |  |
| `fy` | fy | VARCHAR(191) |  | 10 / 10 |  |
| `amount` | amount | DECIMAL(14,2) |  | 10 / 10 |  |

### `batches` → `inventory_batches`

Primary key: `id` VARCHAR(191). Records: 56 in store, 20 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 56 / 20 |  |
| `itemId` | itemId | VARCHAR(191) | FK → inventory_items | 56 / 20 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 56 / 20 |  |
| `batchNo` | batchNo | VARCHAR(191) |  | 56 / 20 |  |
| `mfgDate` | mfgDate | DATE |  | 56 / 20 | "" ⇄ NULL |
| `expiryDate` | expiryDate | DATE |  | 56 / 20 | "" ⇄ NULL |
| `qty` | qty | DECIMAL(14,4) |  | 56 / 20 |  |
| `rate` | rate | DECIMAL(14,4) |  | 56 / 20 |  |
| `mrp` | mrp | DECIMAL(14,4) |  | 56 / 20 |  |
| `location` | location | VARCHAR(191) |  | 56 / 20 |  |
| `status` | status | VARCHAR(191) | IDX | 56 / 20 |  |
| `source` | source | VARCHAR(191) |  | 56 / 20 |  |
| `receivedAt` | receivedAt | DATETIME(3) |  | 56 / 20 |  |

### `ledger` → `stock_movements`

Primary key: `id` VARCHAR(191). Records: 118 in store, 51 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 118 / 51 |  |
| `at` | at | DATETIME(3) | IDX | 118 / 51 |  |
| `date` | date | DATE | IDX | 118 / 51 |  |
| `txnType` | txnType | VARCHAR(191) |  | 118 / 51 |  |
| `refType` | refType | VARCHAR(191) |  | 118 / 51 |  |
| `refNo` | refNo | VARCHAR(191) |  | 118 / 51 |  |
| `itemId` | itemId | VARCHAR(191) | FK → inventory_items | 118 / 51 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 118 / 51 |  |
| `batchNo` | batchNo | VARCHAR(191) |  | 118 / 51 |  |
| `expiryDate` | expiryDate | DATE |  | 118 / 51 | "" ⇄ NULL |
| `qtyIn` | qtyIn | DECIMAL(14,4) |  | 118 / 51 |  |
| `qtyOut` | qtyOut | DECIMAL(14,4) |  | 118 / 51 |  |
| `rate` | rate | DECIMAL(14,4) |  | 118 / 51 |  |
| `value` | value | DECIMAL(14,2) |  | 118 / 51 |  |
| `party` | party | VARCHAR(191) |  | 118 / 51 |  |
| `department` | department | VARCHAR(191) |  | 118 / 51 |  |
| `by` | by | VARCHAR(191) |  | 118 / 51 |  |
| `role` | role | VARCHAR(191) |  | 118 / 51 |  |
| `stockStatus` | stockStatus | VARCHAR(191) |  | 118 / 51 |  |
| `remarks` | remarks | TEXT |  | 118 / 51 |  |
| `balance` | balance | DECIMAL(14,4) |  | 118 / 51 |  |

### `requests` → `stock_requests`

Primary key: `id` VARCHAR(191). Records: 15 in store, 12 in live-copy. Also writes to: `stock_requests_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 15 / 12 |  |
| `no` | no | VARCHAR(191) | UQ | 15 / 12 |  |
| `date` | date | DATE | IDX | 15 / 12 |  |
| `department` | department | VARCHAR(191) |  | 15 / 12 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 15 / 12 |  |
| `requiredDate` | requiredDate | DATE |  | 15 / 12 |  |
| `priority` | priority | VARCHAR(191) |  | 15 / 12 |  |
| `remarks` | remarks | TEXT |  | 15 / 12 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 15 / 12 |  |
| `status` | status | VARCHAR(191) | IDX | 15 / 12 |  |
| `lines` | stock_requests_lines.(one row per element) |  |  | 15 / 12 | seq = array position |
| `lines[].itemId` | stock_requests_lines.itemId | VARCHAR(191) | FK → inventory_items | 35 / 31 |  |
| `lines[].reqQty` | stock_requests_lines.reqQty | DECIMAL(14,4) |  | 35 / 31 |  |
| `lines[].availableAtRequest` | stock_requests_lines.availableAtRequest | DECIMAL(14,4) |  | 35 / 31 |  |
| `lines[].shortageAtRequest` | stock_requests_lines.shortageAtRequest | DECIMAL(14,4) |  | 35 / 31 |  |
| `lines[].issuedQty` | stock_requests_lines.issuedQty | DECIMAL(14,4) |  | 35 / 31 |  |
| `lines[].remarks` | stock_requests_lines.remarks | TEXT |  | 35 / 31 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 15 / 12 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 15 / 12 |  |
| `log` | record_logs.(one row per entry) |  |  | 15 / 12 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 32 / 24 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 32 / 24 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 32 / 24 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 32 / 24 |  |
| `log[].note` | record_logs.note | TEXT |  | 32 / 24 |  |
| `submittedAt` | submittedAt | DATETIME(3) |  | 3 / 0 |  |

### `issues` → `stock_issues`

Primary key: `id` VARCHAR(191). Records: 14 in store, 12 in live-copy. Also writes to: `stock_issues_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 14 / 12 |  |
| `no` | no | VARCHAR(191) | UQ | 14 / 12 |  |
| `date` | date | DATE | IDX | 14 / 12 |  |
| `requestId` | requestId | VARCHAR(191) | FK → stock_requests | 14 / 12 |  |
| `department` | department | VARCHAR(191) |  | 14 / 12 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 14 / 12 |  |
| `receiverName` | receiverName | VARCHAR(191) |  | 14 / 12 |  |
| `remarks` | remarks | TEXT |  | 14 / 12 |  |
| `lines` | stock_issues_lines.(one row per element) |  |  | 14 / 12 | seq = array position |
| `lines[].lineIdx` | stock_issues_lines.lineIdx | INT |  | 36 / 31 |  |
| `lines[].itemId` | stock_issues_lines.itemId | VARCHAR(191) | FK → inventory_items | 36 / 31 |  |
| `lines[].batchId` | stock_issues_lines.batchId | VARCHAR(191) | FK → inventory_batches | 36 / 31 |  |
| `lines[].batchNo` | stock_issues_lines.batchNo | VARCHAR(191) |  | 36 / 31 |  |
| `lines[].expiryDate` | stock_issues_lines.expiryDate | DATE |  | 36 / 31 | "" ⇄ NULL |
| `lines[].qty` | stock_issues_lines.qty | DECIMAL(14,4) |  | 36 / 31 |  |
| `lines[].rate` | stock_issues_lines.rate | DECIMAL(14,4) |  | 36 / 31 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 14 / 12 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 14 / 12 |  |
| `log` | record_logs.(one row per entry) |  |  | 14 / 12 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 14 / 12 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 14 / 12 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 14 / 12 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 14 / 12 |  |
| `log[].note` | record_logs.note | TEXT |  | 14 / 12 |  |

### `assets` → `inventory_assets`

Primary key: `id` VARCHAR(191). Records: 2 in store, 2 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 2 |  |
| `tag` | tag | VARCHAR(191) |  | 2 / 2 |  |
| `itemId` | itemId | VARCHAR(191) | FK → inventory_items | 2 / 2 |  |
| `serialNo` | serialNo | VARCHAR(191) |  | 2 / 2 |  |
| `warrantyTill` | warrantyTill | DATE |  | 2 / 2 |  |
| `cost` | cost | DECIMAL(14,2) |  | 2 / 2 |  |
| `purchaseDate` | purchaseDate | DATE |  | 2 / 2 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 2 / 2 |  |
| `grnNo` | grnNo | VARCHAR(191) |  | 2 / 2 |  |
| `poNo` | poNo | VARCHAR(191) |  | 2 / 2 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 2 / 2 |  |
| `department` | department | VARCHAR(191) |  | 2 / 2 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 2 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 2 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 2 / 2 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 2 / 2 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 2 / 2 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 2 / 2 |  |
| `log[].note` | record_logs.note | TEXT |  | 2 / 2 |  |

### `prs` → `purchase_requests`

Primary key: `id` VARCHAR(191). Records: 10 in store, 0 in live-copy. Also writes to: `purchase_requests_attachments`, `purchase_requests_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 10 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 10 / 0 |  |
| `date` | date | DATE | IDX | 10 / 0 |  |
| `department` | department | VARCHAR(191) |  | 10 / 0 |  |
| `requestId` | requestId | VARCHAR(191) | FK → stock_requests | 10 / 0 | "" ⇄ NULL |
| `requiredDate` | requiredDate | DATE |  | 10 / 0 |  |
| `priority` | priority | VARCHAR(191) |  | 10 / 0 |  |
| `justification` | justification | TEXT |  | 10 / 0 |  |
| `attachments` | purchase_requests_attachments.(one row per element) |  |  | 10 / 0 | seq = array position |
| `attachments[]` | purchase_requests_attachments.value | VARCHAR(191) |  | code only |  |
| `lines` | purchase_requests_lines.(one row per element) |  |  | 10 / 0 | seq = array position |
| `lines[].itemId` | purchase_requests_lines.itemId | VARCHAR(191) | FK → inventory_items | 13 / 0 |  |
| `lines[].qty` | purchase_requests_lines.qty | DECIMAL(14,4) |  | 13 / 0 |  |
| `lines[].estRate` | purchase_requests_lines.estRate | DECIMAL(14,4) |  | 13 / 0 |  |
| `lines[].amount` | purchase_requests_lines.amount | DECIMAL(14,2) |  | 13 / 0 |  |
| `lines[].stockAtPr` | purchase_requests_lines.stockAtPr | DECIMAL(14,4) |  | 13 / 0 |  |
| `lines[].remarks` | purchase_requests_lines.remarks | TEXT |  | 13 / 0 |  |
| `estimate` | estimate | DECIMAL(14,2) |  | 10 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 10 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 10 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 10 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 10 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 51 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 51 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 51 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 51 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 51 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 9 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 9 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 9 / 0 |  |

### `rfqs` → `rfqs`

Primary key: `id` VARCHAR(191). Records: 6 in store, 0 in live-copy. Also writes to: `rfqs_pr_ids`, `rfqs_vendor_ids`, `rfqs_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 6 / 0 |  |
| `date` | date | DATE | IDX | 6 / 0 |  |
| `prIds` | rfqs_pr_ids.(one row per element) |  |  | 6 / 0 | seq = array position |
| `prIds[]` | rfqs_pr_ids.prId | VARCHAR(191) | FK → purchase_requests | 7 / 0 |  |
| `vendorIds` | rfqs_vendor_ids.(one row per element) |  |  | 6 / 0 | seq = array position |
| `vendorIds[]` | rfqs_vendor_ids.vendorId | VARCHAR(191) | FK → suppliers | 7 / 0 |  |
| `lines` | rfqs_lines.(one row per element) |  |  | 6 / 0 | seq = array position |
| `lines[].itemId` | rfqs_lines.itemId | VARCHAR(191) | FK → inventory_items | 9 / 0 |  |
| `lines[].qty` | rfqs_lines.qty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].specs` | rfqs_lines.specs | TEXT |  | 9 / 0 |  |
| `deadline` | deadline | DATE |  | 6 / 0 |  |
| `deliveryDate` | deliveryDate | DATE |  | 6 / 0 |  |
| `terms` | terms | TEXT |  | 6 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 6 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 6 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 6 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 24 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 24 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 24 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 24 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 24 / 0 |  |
| `sentAt` | sentAt | DATETIME(3) |  | 6 / 0 |  |
| `awardedQuotationId` | awardedQuotationId | VARCHAR(191) | FK → quotations | 6 / 0 |  |

### `quotations` → `quotations`

Primary key: `id` VARCHAR(191). Records: 6 in store, 0 in live-copy. Also writes to: `quotations_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 6 / 0 |  |
| `rfqId` | rfqId | VARCHAR(191) | FK → rfqs | 6 / 0 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 6 / 0 |  |
| `quoteRef` | quoteRef | VARCHAR(191) |  | 6 / 0 |  |
| `quoteDate` | quoteDate | DATE |  | 6 / 0 |  |
| `validTill` | validTill | DATE |  | 6 / 0 |  |
| `deliveryDays` | deliveryDays | INT |  | 6 / 0 |  |
| `paymentTerms` | paymentTerms | TEXT |  | 6 / 0 |  |
| `creditDays` | creditDays | INT |  | 6 / 0 |  |
| `freight` | freight | DECIMAL(14,2) |  | 6 / 0 |  |
| `remarks` | remarks | TEXT |  | 6 / 0 |  |
| `lines` | quotations_lines.(one row per element) |  |  | 6 / 0 | seq = array position |
| `lines[].itemId` | quotations_lines.itemId | VARCHAR(191) | FK → inventory_items | 9 / 0 |  |
| `lines[].qty` | quotations_lines.qty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].rate` | quotations_lines.rate | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].discountPct` | quotations_lines.discountPct | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].gstPct` | quotations_lines.gstPct | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].brandOffered` | quotations_lines.brandOffered | VARCHAR(191) |  | 9 / 0 |  |
| `lines[].specCompliant` | quotations_lines.specCompliant | VARCHAR(191) |  | 9 / 0 |  |
| `total` | total | DECIMAL(14,2) |  | 6 / 0 |  |
| `lateEntry` | lateEntry | TINYINT(1) |  | 6 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 6 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 6 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 6 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 12 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 12 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 12 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 12 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 12 / 0 |  |
| `selectedBy` | selectedBy | VARCHAR(191) |  | 6 / 0 |  |
| `selectedAt` | selectedAt | DATETIME(3) |  | 6 / 0 |  |
| `justification` | justification | TEXT |  | 6 / 0 |  |

### `pos` → `purchase_orders`

Primary key: `id` VARCHAR(191). Records: 7 in store, 0 in live-copy. Also writes to: `purchase_orders_pr_ids`, `purchase_orders_lines`, `purchase_orders_amendments`, `purchase_orders_amendments_changes`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 7 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 7 / 0 |  |
| `date` | date | DATE | IDX | 7 / 0 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 7 / 0 |  |
| `prIds` | purchase_orders_pr_ids.(one row per element) |  |  | 7 / 0 | seq = array position |
| `prIds[]` | purchase_orders_pr_ids.prId | VARCHAR(191) | FK → purchase_requests | 8 / 0 |  |
| `rfqId` | rfqId | VARCHAR(191) | FK → rfqs | 7 / 0 | "" ⇄ NULL |
| `quotationId` | quotationId | VARCHAR(191) | FK → quotations | 7 / 0 | "" ⇄ NULL |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 7 / 0 |  |
| `paymentTerms` | paymentTerms | TEXT |  | 7 / 0 |  |
| `creditDays` | creditDays | INT |  | 7 / 0 |  |
| `freight` | freight | DECIMAL(14,2) |  | 7 / 0 |  |
| `remarks` | remarks | TEXT |  | 7 / 0 |  |
| `lines` | purchase_orders_lines.(one row per element) |  |  | 7 / 0 | seq = array position |
| `lines[].itemId` | purchase_orders_lines.itemId | VARCHAR(191) | FK → inventory_items | 10 / 0 |  |
| `lines[].qty` | purchase_orders_lines.qty | DECIMAL(14,4) |  | 10 / 0 |  |
| `lines[].rate` | purchase_orders_lines.rate | DECIMAL(14,4) |  | 10 / 0 |  |
| `lines[].discountPct` | purchase_orders_lines.discountPct | DECIMAL(14,4) |  | 10 / 0 |  |
| `lines[].gstPct` | purchase_orders_lines.gstPct | DECIMAL(14,4) |  | 10 / 0 |  |
| `lines[].expectedDate` | purchase_orders_lines.expectedDate | DATE |  | 10 / 0 |  |
| `gross` | gross | DECIMAL(14,2) |  | 7 / 0 |  |
| `disc` | disc | DECIMAL(14,2) |  | 7 / 0 |  |
| `taxable` | taxable | DECIMAL(14,2) |  | 7 / 0 |  |
| `tax` | tax | DECIMAL(14,2) |  | 7 / 0 |  |
| `total` | total | DECIMAL(14,2) |  | 7 / 0 |  |
| `revision` | revision | INT |  | 7 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 7 / 0 |  |
| `amendments` | purchase_orders_amendments.(one row per element) |  |  | 7 / 0 | seq = array position |
| `amendments[].revision` | purchase_orders_amendments.revision | INT |  | code only |  |
| `amendments[].at` | purchase_orders_amendments.at | DATETIME(3) |  | code only |  |
| `amendments[].by` | purchase_orders_amendments.by | VARCHAR(191) |  | code only |  |
| `amendments[].reason` | purchase_orders_amendments.reason | TEXT |  | code only |  |
| `amendments[].previousTotal` | purchase_orders_amendments.previousTotal | DECIMAL(14,2) |  | code only |  |
| `amendments[].changes` | purchase_orders_amendments_changes.(one row per element) |  |  | code only | seq = array position |
| `amendments[].changes[]` | purchase_orders_amendments_changes.value | VARCHAR(191) |  | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | 7 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 7 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 7 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 31 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 31 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 31 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 31 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 31 / 0 |  |
| `approvedBy` | approvedBy | VARCHAR(191) |  | 6 / 0 |  |
| `approvedAt` | approvedAt | DATETIME(3) |  | 6 / 0 |  |
| `sentAt` | sentAt | DATETIME(3) |  | 6 / 0 |  |
| `sentVia` | sentVia | VARCHAR(191) |  | 6 / 0 |  |

### `grns` → `grns`

Primary key: `id` VARCHAR(191). Records: 6 in store, 0 in live-copy. Also writes to: `grns_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 6 / 0 |  |
| `receiptNo` | receiptNo | VARCHAR(191) |  | 6 / 0 |  |
| `grnNo` | grnNo | VARCHAR(191) |  | 6 / 0 |  |
| `date` | date | DATE | IDX | 6 / 0 |  |
| `poId` | poId | VARCHAR(191) | FK → purchase_orders | 6 / 0 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 6 / 0 |  |
| `invoiceNo` | invoiceNo | VARCHAR(191) |  | 6 / 0 |  |
| `invoiceDate` | invoiceDate | DATE |  | 6 / 0 |  |
| `challanNo` | challanNo | VARCHAR(191) |  | 6 / 0 |  |
| `receivedBy` | receivedBy | VARCHAR(191) |  | 6 / 0 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 6 / 0 |  |
| `remarks` | remarks | TEXT |  | 6 / 0 |  |
| `lines` | grns_lines.(one row per element) |  |  | 6 / 0 | seq = array position |
| `lines[].lineIdx` | grns_lines.lineIdx | INT |  | 9 / 0 |  |
| `lines[].itemId` | grns_lines.itemId | VARCHAR(191) | FK → inventory_items | 9 / 0 |  |
| `lines[].orderedQty` | grns_lines.orderedQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].pendingQty` | grns_lines.pendingQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].receivedQty` | grns_lines.receivedQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].batchNo` | grns_lines.batchNo | VARCHAR(191) |  | 9 / 0 |  |
| `lines[].mfgDate` | grns_lines.mfgDate | DATE |  | 9 / 0 |  |
| `lines[].expiryDate` | grns_lines.expiryDate | DATE |  | 9 / 0 |  |
| `lines[].mrp` | grns_lines.mrp | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].rate` | grns_lines.rate | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].gstPct` | grns_lines.gstPct | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].shortExpiry` | grns_lines.shortExpiry | TINYINT(1) |  | 9 / 0 |  |
| `lines[].acceptedQty` | grns_lines.acceptedQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].rejectedQty` | grns_lines.rejectedQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].quarantineQty` | grns_lines.quarantineQty | DECIMAL(14,4) |  | 9 / 0 |  |
| `lines[].rejectReason` | grns_lines.rejectReason | TEXT |  | 9 / 0 |  |
| `lines[].batchId` | grns_lines.batchId | VARCHAR(191) | FK → inventory_batches | 9 / 0 |  |
| `qc` | (flattened: qc_*) |  |  | 6 / 0 | NULL columns when the object is absent |
| `qc.packaging` | qc_packaging | VARCHAR(191) |  | 6 / 0 |  |
| `qc.quality` | qc_quality | VARCHAR(191) |  | 6 / 0 |  |
| `qc.qtyVerified` | qc_qtyVerified | VARCHAR(191) |  | 6 / 0 |  |
| `qc.remarks` | qc_remarks | TEXT |  | 6 / 0 |  |
| `qc.inspector` | qc_inspector | VARCHAR(191) |  | 6 / 0 |  |
| `qc.at` | qc_at | DATETIME(3) |  | 6 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 6 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 6 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 6 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 6 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 18 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 18 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 18 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 18 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 18 / 0 |  |
| `grnAt` | grnAt | DATETIME(3) |  | 6 / 0 |  |
| `grnBy` | grnBy | VARCHAR(191) |  | 6 / 0 |  |

### `purchaseReturns` → `purchase_returns`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `purchase_returns_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `date` | date | DATE | IDX | 1 / 0 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 1 / 0 |  |
| `grnId` | grnId | VARCHAR(191) | FK → grns | 1 / 0 | "" ⇄ NULL |
| `poId` | poId | VARCHAR(191) | FK → purchase_orders | 1 / 0 | "" ⇄ NULL |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 1 / 0 |  |
| `source` | source | VARCHAR(191) |  | 1 / 0 |  |
| `reason` | reason | TEXT |  | 1 / 0 |  |
| `lines` | purchase_returns_lines.(one row per element) |  |  | 1 / 0 | seq = array position |
| `lines[].itemId` | purchase_returns_lines.itemId | VARCHAR(191) | FK → inventory_items | 1 / 0 |  |
| `lines[].batchId` | purchase_returns_lines.batchId | VARCHAR(191) | FK → inventory_batches | 1 / 0 |  |
| `lines[].batchNo` | purchase_returns_lines.batchNo | VARCHAR(191) |  | 1 / 0 |  |
| `lines[].expiryDate` | purchase_returns_lines.expiryDate | DATE |  | 1 / 0 |  |
| `lines[].qty` | purchase_returns_lines.qty | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].rate` | purchase_returns_lines.rate | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].gstPct` | purchase_returns_lines.gstPct | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].reason` | purchase_returns_lines.reason | TEXT |  | 1 / 0 |  |
| `lines[].fromStock` | purchase_returns_lines.fromStock | TINYINT(1) |  | 1 / 0 |  |
| `lines[].stockStatus` | purchase_returns_lines.stockStatus | VARCHAR(191) |  | 1 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 3 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 3 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 3 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 3 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 3 / 0 |  |
| `gatePass` | gatePass | VARCHAR(191) |  | 1 / 0 |  |
| `dispatchedAt` | dispatchedAt | DATETIME(3) |  | 1 / 0 |  |
| `creditNoteNo` | creditNoteNo | VARCHAR(191) |  | 1 / 0 |  |
| `creditAmount` | creditAmount | DECIMAL(14,2) |  | 1 / 0 |  |

### `transfers` → `stock_transfers`

Primary key: `id` VARCHAR(191). Records: 4 in store, 0 in live-copy. Also writes to: `stock_transfers_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 4 / 0 |  |
| `date` | date | DATE | IDX | 4 / 0 |  |
| `fromWarehouseId` | fromWarehouseId | VARCHAR(191) | FK → warehouses | 4 / 0 |  |
| `toWarehouseId` | toWarehouseId | VARCHAR(191) | FK → warehouses | 4 / 0 |  |
| `remarks` | remarks | TEXT |  | 4 / 0 |  |
| `lines` | stock_transfers_lines.(one row per element) |  |  | 4 / 0 | seq = array position |
| `lines[].itemId` | stock_transfers_lines.itemId | VARCHAR(191) | FK → inventory_items | 7 / 0 |  |
| `lines[].batchId` | stock_transfers_lines.batchId | VARCHAR(191) | FK → inventory_batches | 7 / 0 |  |
| `lines[].batchNo` | stock_transfers_lines.batchNo | VARCHAR(191) |  | 7 / 0 |  |
| `lines[].expiryDate` | stock_transfers_lines.expiryDate | DATE |  | 7 / 0 |  |
| `lines[].qty` | stock_transfers_lines.qty | DECIMAL(14,4) |  | 7 / 0 |  |
| `lines[].rate` | stock_transfers_lines.rate | DECIMAL(14,4) |  | 7 / 0 |  |
| `lines[].mfgDate` | stock_transfers_lines.mfgDate | DATE |  | 7 / 0 |  |
| `lines[].mrp` | stock_transfers_lines.mrp | DECIMAL(14,4) |  | 7 / 0 |  |
| `lines[].location` | stock_transfers_lines.location | VARCHAR(191) |  | 7 / 0 |  |
| `value` | value | DECIMAL(14,2) |  | 4 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 0 |  |
| `dispatchedBy` | dispatchedBy | VARCHAR(191) |  | 4 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 4 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 4 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 8 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 8 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 8 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 8 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 8 / 0 |  |
| `receivedBy` | receivedBy | VARCHAR(191) |  | 4 / 0 |  |
| `receivedAt` | receivedAt | DATETIME(3) |  | 4 / 0 |  |

### `adjustments` → `stock_adjustments`

Primary key: `id` VARCHAR(191). Records: 3 in store, 0 in live-copy. Also writes to: `stock_adjustments_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 3 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 3 / 0 |  |
| `date` | date | DATE | IDX | 3 / 0 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 3 / 0 |  |
| `reason` | reason | TEXT |  | 3 / 0 |  |
| `remarks` | remarks | TEXT |  | 3 / 0 |  |
| `lines` | stock_adjustments_lines.(one row per element) |  |  | 3 / 0 | seq = array position |
| `lines[].mode` | stock_adjustments_lines.mode | VARCHAR(191) |  | 3 / 0 |  |
| `lines[].batchId` | stock_adjustments_lines.batchId | VARCHAR(191) | FK → inventory_batches | 3 / 0 |  |
| `lines[].itemId` | stock_adjustments_lines.itemId | VARCHAR(191) | FK → inventory_items | 3 / 0 |  |
| `lines[].batchNo` | stock_adjustments_lines.batchNo | VARCHAR(191) |  | 3 / 0 |  |
| `lines[].expiryDate` | stock_adjustments_lines.expiryDate | DATE |  | 3 / 0 |  |
| `lines[].qty` | stock_adjustments_lines.qty | DECIMAL(14,4) |  | 3 / 0 |  |
| `lines[].rate` | stock_adjustments_lines.rate | DECIMAL(14,4) |  | 3 / 0 |  |
| `value` | value | DECIMAL(14,2) |  | 3 / 0 |  |
| `source` | source | VARCHAR(191) |  | 3 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 3 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 3 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 3 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 3 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 5 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 5 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 5 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 5 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 5 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 2 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 2 / 0 |  |

### `counts` → `stock_counts`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `stock_counts_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `date` | date | DATE | IDX | 1 / 0 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 1 / 0 |  |
| `categoryId` | categoryId | VARCHAR(191) | FK → inventory_categories | 1 / 0 |  |
| `countType` | countType | VARCHAR(191) |  | 1 / 0 |  |
| `countedBy` | countedBy | VARCHAR(191) |  | 1 / 0 |  |
| `lines` | stock_counts_lines.(one row per element) |  |  | 1 / 0 | seq = array position |
| `lines[].batchId` | stock_counts_lines.batchId | VARCHAR(191) | FK → inventory_batches | 1 / 0 |  |
| `lines[].itemId` | stock_counts_lines.itemId | VARCHAR(191) | FK → inventory_items | 1 / 0 |  |
| `lines[].batchNo` | stock_counts_lines.batchNo | VARCHAR(191) |  | 1 / 0 |  |
| `lines[].expiryDate` | stock_counts_lines.expiryDate | DATE |  | 1 / 0 |  |
| `lines[].location` | stock_counts_lines.location | VARCHAR(191) |  | 1 / 0 |  |
| `lines[].rate` | stock_counts_lines.rate | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].systemQty` | stock_counts_lines.systemQty | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].physicalQty` | stock_counts_lines.physicalQty | DECIMAL(14,4) |  | 1 / 0 | text or number in JSON; "" ⇄ NULL |
| `lines[].reason` | stock_counts_lines.reason | TEXT |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 1 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 1 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 1 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 1 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 1 / 0 |  |

### `deptReturns` → `department_returns`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `department_returns_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `date` | date | DATE | IDX | 1 / 0 |  |
| `issueId` | issueId | VARCHAR(191) | FK → stock_issues | 1 / 0 |  |
| `department` | department | VARCHAR(191) |  | 1 / 0 |  |
| `warehouseId` | warehouseId | VARCHAR(191) | FK → warehouses | 1 / 0 |  |
| `reason` | reason | TEXT |  | 1 / 0 |  |
| `returnedBy` | returnedBy | VARCHAR(191) |  | 1 / 0 |  |
| `lines` | department_returns_lines.(one row per element) |  |  | 1 / 0 | seq = array position |
| `lines[].issueLineIdx` | department_returns_lines.issueLineIdx | INT |  | 1 / 0 |  |
| `lines[].itemId` | department_returns_lines.itemId | VARCHAR(191) | FK → inventory_items | 1 / 0 |  |
| `lines[].batchId` | department_returns_lines.batchId | VARCHAR(191) | FK → inventory_batches | 1 / 0 |  |
| `lines[].batchNo` | department_returns_lines.batchNo | VARCHAR(191) |  | 1 / 0 |  |
| `lines[].expiryDate` | department_returns_lines.expiryDate | DATE |  | 1 / 0 |  |
| `lines[].rate` | department_returns_lines.rate | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].qty` | department_returns_lines.qty | DECIMAL(14,4) |  | 1 / 0 |  |
| `lines[].condition` | department_returns_lines.condition | VARCHAR(191) |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 2 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 2 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 2 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 2 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 2 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 1 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 1 / 0 |  |

### `invoices` → `supplier_invoices`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `supplier_invoices_grn_ids`, `supplier_invoices_payments`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `vendorId` | vendorId | VARCHAR(191) | FK → suppliers | 1 / 0 |  |
| `poId` | poId | VARCHAR(191) | FK → purchase_orders | 1 / 0 |  |
| `grnIds` | supplier_invoices_grn_ids.(one row per element) |  |  | 1 / 0 | seq = array position |
| `grnIds[]` | supplier_invoices_grn_ids.grnId | VARCHAR(191) | FK → grns | 1 / 0 |  |
| `vendorInvoiceNo` | vendorInvoiceNo | VARCHAR(191) |  | 1 / 0 |  |
| `invoiceDate` | invoiceDate | DATE |  | 1 / 0 |  |
| `taxableAmount` | taxableAmount | DECIMAL(14,2) |  | 1 / 0 |  |
| `gstAmount` | gstAmount | DECIMAL(14,2) |  | 1 / 0 |  |
| `totalAmount` | totalAmount | DECIMAL(14,2) |  | 1 / 0 |  |
| `paymentTerms` | paymentTerms | TEXT |  | 1 / 0 |  |
| `creditDays` | creditDays | INT |  | 1 / 0 |  |
| `dueDate` | dueDate | DATE |  | 1 / 0 |  |
| `remarks` | remarks | TEXT |  | 1 / 0 |  |
| `attachmentName` | attachmentName | VARCHAR(191) |  | 1 / 0 |  |
| `match` | match | VARCHAR(191) |  | 1 / 0 |  |
| `payments` | supplier_invoices_payments.(one row per element) |  |  | 1 / 0 | seq = array position |
| `payments[].id` | supplier_invoices_payments.id | VARCHAR(191) |  | code only |  |
| `payments[].no` | supplier_invoices_payments.no | VARCHAR(191) |  | code only |  |
| `payments[].date` | supplier_invoices_payments.date | DATE |  | code only |  |
| `payments[].mode` | supplier_invoices_payments.mode | VARCHAR(191) |  | code only |  |
| `payments[].reference` | supplier_invoices_payments.reference | VARCHAR(191) |  | code only |  |
| `payments[].amount` | supplier_invoices_payments.amount | DECIMAL(14,2) |  | code only |  |
| `payments[].paid` | supplier_invoices_payments.paid | DECIMAL(14,2) |  | code only |  |
| `payments[].tds` | supplier_invoices_payments.tds | DECIMAL(14,2) |  | code only |  |
| `payments[].remarks` | supplier_invoices_payments.remarks | TEXT |  | code only |  |
| `payments[].by` | supplier_invoices_payments.by | VARCHAR(191) |  | code only |  |
| `payments[].at` | supplier_invoices_payments.at | DATETIME(3) |  | code only |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 1 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 1 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 1 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 1 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 1 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 1 / 0 |  |

### `counters` → `document_counters`

Records: 15 in store, 3 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `counters` | counterKey | VARCHAR(191) | PK | 1 / 1 | one row per key; module = 'inventory' |
| `<key>` | value | INT |  | 15 / 3 | only ever increases |

## Finance (`finance.json`)

### `packages` → `finance_packages`

Primary key: `id` VARCHAR(191). Records: 4 in store, 4 in live-copy. Also writes to: `finance_packages_inclusions`, `finance_packages_exclusions`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 4 / 4 |  |
| `code` | code | VARCHAR(191) |  | 4 / 4 |  |
| `name` | name | VARCHAR(191) |  | 4 / 4 |  |
| `category` | category | VARCHAR(191) |  | 4 / 4 |  |
| `price` | price | DECIMAL(14,2) |  | 4 / 4 |  |
| `days` | days | DECIMAL(8,2) |  | 4 / 4 |  |
| `payerType` | payerType | VARCHAR(191) |  | 4 / 4 |  |
| `inclusions` | finance_packages_inclusions.(one row per element) |  |  | 4 / 4 | seq = array position |
| `inclusions[]` | finance_packages_inclusions.value | VARCHAR(191) |  | 18 / 18 |  |
| `exclusions` | finance_packages_exclusions.(one row per element) |  |  | 4 / 4 | seq = array position |
| `exclusions[]` | finance_packages_exclusions.value | VARCHAR(191) |  | 8 / 8 |  |
| `status` | status | VARCHAR(191) | IDX | 4 / 4 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 4 / 4 | "" ⇄ NULL |
| `log` | record_logs.(one row per entry) |  |  | 4 / 4 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `bills` → `invoices`

Primary key: `id` VARCHAR(191). Records: 10 in store, 2 in live-copy. Also writes to: `invoice_items`, `invoices_payments`, `record_logs`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 10 / 2 |  |
| `no` | no | VARCHAR(191) | UQ | 10 / 2 |  |
| `invoiceNo` | invoiceNo | VARCHAR(191) |  | 10 / 2 |  |
| `type` | type | VARCHAR(191) |  | 10 / 2 |  |
| `date` | date | DATE | IDX | 10 / 2 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 10 / 2 |  |
| `appointmentId` | appointmentId | VARCHAR(191) | REF → appointments | 10 / 2 | "" ⇄ NULL |
| `admissionId` | admissionId | VARCHAR(191) | REF → admissions | 10 / 2 | "" ⇄ NULL |
| `payerType` | payerType | VARCHAR(191) |  | 10 / 2 |  |
| `insurer` | insurer | VARCHAR(191) |  | 10 / 2 |  |
| `policyNo` | policyNo | VARCHAR(191) |  | 10 / 2 |  |
| `tpa` | tpa | VARCHAR(191) |  | 10 / 2 |  |
| `corporate` | corporate | VARCHAR(191) |  | 10 / 2 |  |
| `packageId` | packageId | VARCHAR(191) | FK → finance_packages | 10 / 2 | "" ⇄ NULL |
| `notes` | notes | TEXT |  | 10 / 2 |  |
| `lines` | invoice_items.(one row per element) |  |  | 10 / 2 | seq = array position |
| `lines[].sn` | invoice_items.sn | INT |  | 24 / 4 |  |
| `lines[].serviceId` | invoice_items.serviceId | VARCHAR(191) | REF → services | 24 / 4 | "" ⇄ NULL |
| `lines[].name` | invoice_items.name | VARCHAR(191) |  | 24 / 4 |  |
| `lines[].category` | invoice_items.category | VARCHAR(191) |  | 24 / 4 |  |
| `lines[].qty` | invoice_items.qty | DECIMAL(14,4) |  | 24 / 4 |  |
| `lines[].rate` | invoice_items.rate | DECIMAL(14,4) |  | 24 / 4 |  |
| `lines[].gross` | invoice_items.gross | DECIMAL(14,2) |  | 24 / 4 |  |
| `lines[].discount` | invoice_items.discount | DECIMAL(14,2) |  | 24 / 4 |  |
| `lines[].taxable` | invoice_items.taxable | DECIMAL(14,2) |  | 24 / 4 |  |
| `lines[].gstPct` | invoice_items.gstPct | DECIMAL(14,4) |  | 24 / 4 |  |
| `lines[].gst` | invoice_items.gst | DECIMAL(14,2) |  | 24 / 4 |  |
| `lines[].amount` | invoice_items.amount | DECIMAL(14,2) |  | 24 / 4 |  |
| `lines[].notes` | invoice_items.notes | TEXT |  | 24 / 4 |  |
| `lines[].source` | invoice_items.source | VARCHAR(191) |  | 24 / 4 |  |
| `lines[].ref` | invoice_items.ref | VARCHAR(191) |  | 24 / 4 |  |
| `gross` | gross | DECIMAL(14,2) |  | 10 / 2 |  |
| `discountPct` | discountPct | DECIMAL(14,4) |  | 10 / 2 |  |
| `discount` | discount | DECIMAL(14,2) |  | 10 / 2 |  |
| `discountReason` | discountReason | TEXT |  | 10 / 2 |  |
| `taxable` | taxable | DECIMAL(14,2) |  | 10 / 2 |  |
| `tax` | tax | DECIMAL(14,2) |  | 10 / 2 |  |
| `net` | amount | DECIMAL(14,2) |  | 10 / 2 | reuses existing column |
| `paid` | paid | DECIMAL(14,2) |  | 10 / 2 |  |
| `balance` | balance | DECIMAL(14,2) |  | 10 / 2 |  |
| `refunded` | refunded | DECIMAL(14,2) |  | 10 / 2 |  |
| `claimId` | claimId | VARCHAR(191) | FK → insurance_claims | 10 / 2 | "" ⇄ NULL |
| `status` | status | VARCHAR(191) | IDX | 10 / 2 |  |
| `payments` | invoices_payments.(one row per element) |  |  | 10 / 2 | seq = array position |
| `payments[].receiptNo` | invoices_payments.receiptNo | VARCHAR(191) |  | 7 / 1 |  |
| `payments[].at` | invoices_payments.at | DATETIME(3) |  | 7 / 1 |  |
| `payments[].date` | invoices_payments.date | DATE |  | 7 / 1 |  |
| `payments[].mode` | invoices_payments.mode | VARCHAR(191) |  | 7 / 1 |  |
| `payments[].amount` | invoices_payments.amount | DECIMAL(14,2) |  | 7 / 1 |  |
| `payments[].ref` | invoices_payments.ref | VARCHAR(191) |  | 7 / 1 |  |
| `payments[].accountName` | invoices_payments.accountName | VARCHAR(191) |  | 7 / 1 |  |
| `payments[].by` | invoices_payments.by | VARCHAR(191) |  | 7 / 1 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 10 / 2 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 10 / 2 |  |
| `log` | record_logs.(one row per entry) |  |  | 10 / 2 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 31 / 5 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 31 / 5 |  |
| `log[].note` | record_logs.note | TEXT |  | 31 / 5 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 31 / 5 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 31 / 5 |  |
| `finalisedBy` | finalisedBy | VARCHAR(191) |  | 10 / 2 |  |
| `finalisedAt` | finalisedAt | DATETIME(3) |  | 10 / 2 |  |
| `cancelReason` | cancelReason | TEXT |  | 1 / 0 |  |
| `cancelledBy` | cancelledBy | VARCHAR(191) |  | 1 / 0 |  |
| `cancelledAt` | cancelledAt | DATETIME(3) |  | 1 / 0 |  |

### `advances` → `finance_advances`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 0 |  |
| `date` | date | DATE | IDX | 2 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 2 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 2 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | REF → admissions | 2 / 0 | "" ⇄ NULL |
| `purpose` | purpose | VARCHAR(191) |  | 2 / 0 |  |
| `mode` | mode | VARCHAR(191) |  | 2 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 2 / 0 |  |
| `used` | used | DECIMAL(14,2) |  | 2 / 0 |  |
| `refunded` | refunded | DECIMAL(14,2) |  | 2 / 0 |  |
| `balance` | balance | DECIMAL(14,2) |  | 2 / 0 |  |
| `ref` | ref | VARCHAR(191) |  | 2 / 0 |  |
| `accountId` | accountId | VARCHAR(191) | FK → finance_accounts | 2 / 0 |  |
| `accountName` | accountName | VARCHAR(191) |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `by` | by | VARCHAR(191) |  | 2 / 0 |  |
| `role` | role | VARCHAR(191) |  | 2 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 4 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 4 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 4 / 0 |  |

### `payments` → `finance_payments`

Primary key: `id` VARCHAR(191). Records: 12 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 12 / 1 |  |
| `no` | no | VARCHAR(191) | UQ | 12 / 1 |  |
| `date` | date | DATE | IDX | 12 / 1 |  |
| `at` | at | DATETIME(3) | IDX | 12 / 1 |  |
| `kind` | kind | VARCHAR(191) |  | 12 / 1 |  |
| `advanceId` | advanceId | VARCHAR(191) | FK → finance_advances | 4 / 0 |  |
| `advanceNo` | advanceNo | VARCHAR(191) |  | 3 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 10 / 1 |  |
| `mode` | mode | VARCHAR(191) |  | 12 / 1 |  |
| `amount` | amount | DECIMAL(14,2) |  | 12 / 1 |  |
| `ref` | ref | VARCHAR(191) |  | 12 / 1 |  |
| `accountId` | accountId | VARCHAR(191) | FK → finance_accounts | 12 / 1 | "" ⇄ NULL |
| `accountName` | accountName | VARCHAR(191) |  | 12 / 1 |  |
| `remarks` | remarks | TEXT |  | 12 / 1 |  |
| `by` | by | VARCHAR(191) |  | 12 / 1 |  |
| `role` | role | VARCHAR(191) |  | 12 / 1 |  |
| `billId` | billId | VARCHAR(191) | FK → invoices | 8 / 1 | "" ⇄ NULL |
| `billNo` | billNo | VARCHAR(191) |  | 7 / 1 |  |
| `invoiceNo` | invoiceNo | VARCHAR(191) |  | 7 / 1 |  |
| `refundId` | refundId | VARCHAR(191) | FK → finance_refunds | 1 / 0 |  |
| `refundNo` | refundNo | VARCHAR(191) |  | 1 / 0 |  |
| `claimId` | claimId | VARCHAR(191) | FK → insurance_claims | 1 / 0 |  |
| `claimNo` | claimNo | VARCHAR(191) |  | 1 / 0 |  |
| `vendorBillId` | vendorBillId | VARCHAR(191) | FK → finance_vendor_bills | 1 / 0 |  |
| `vendorBillNo` | vendorBillNo | VARCHAR(191) |  | 1 / 0 |  |
| `party` | party | VARCHAR(191) |  | 2 / 0 |  |
| `expenseId` | expenseId | VARCHAR(191) | FK → finance_expenses | 1 / 0 |  |
| `expenseNo` | expenseNo | VARCHAR(191) |  | 1 / 0 |  |

### `refunds` → `finance_refunds`

Primary key: `id` VARCHAR(191). Records: 1 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 1 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 1 / 0 |  |
| `date` | date | DATE | IDX | 1 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 1 / 0 |  |
| `against` | against | VARCHAR(191) |  | 1 / 0 |  |
| `billId` | billId | VARCHAR(191) | FK → invoices | 1 / 0 | "" ⇄ NULL |
| `advanceId` | advanceId | VARCHAR(191) | FK → finance_advances | 1 / 0 |  |
| `refNo` | refNo | VARCHAR(191) |  | 1 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 1 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 1 / 0 |  |
| `reason` | reason | TEXT |  | 1 / 0 |  |
| `remarks` | remarks | TEXT |  | 1 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 1 / 0 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 1 / 0 |  |
| `requestedRole` | requestedRole | VARCHAR(191) |  | 1 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 1 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 3 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 3 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 3 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 3 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 3 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 1 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 1 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 1 / 0 |  |
| `paidAt` | paidAt | DATETIME(3) |  | 1 / 0 |  |
| `paidBy` | paidBy | VARCHAR(191) |  | 1 / 0 |  |
| `mode` | mode | VARCHAR(191) |  | 1 / 0 |  |
| `paymentRef` | paymentRef | VARCHAR(191) |  | 1 / 0 |  |
| `accountName` | accountName | VARCHAR(191) |  | 1 / 0 |  |
| `receiptNo` | receiptNo | VARCHAR(191) |  | 1 / 0 |  |

### `discounts` → `finance_discounts`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 0 |  |
| `date` | date | DATE | IDX | 2 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 2 / 0 |  |
| `billId` | billId | VARCHAR(191) | FK → invoices | 2 / 0 |  |
| `billNo` | billNo | VARCHAR(191) |  | 2 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 2 / 0 |  |
| `gross` | gross | DECIMAL(14,2) |  | 2 / 0 |  |
| `pct` | pct | DECIMAL(14,4) |  | 2 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 2 / 0 |  |
| `reason` | reason | TEXT |  | 2 / 0 |  |
| `justification` | justification | TEXT |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `requestedBy` | requestedBy | VARCHAR(191) |  | 2 / 0 |  |
| `requestedRole` | requestedRole | VARCHAR(191) |  | 2 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 3 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 3 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 3 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 3 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 3 / 0 |  |
| `approvedPct` | approvedPct | DECIMAL(14,4) |  | 1 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 1 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 1 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 1 / 0 |  |

### `claims` → `insurance_claims`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy. Also writes to: `record_logs`. Reuses an existing table.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 0 |  |
| `date` | date | DATE | IDX | 2 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 2 / 0 |  |
| `billId` | billId | VARCHAR(191) | FK → invoices | 2 / 0 |  |
| `billNo` | billNo | VARCHAR(191) |  | 2 / 0 |  |
| `invoiceNo` | invoiceNo | VARCHAR(191) |  | 2 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 2 / 0 |  |
| `insurer` | provider | VARCHAR(191) |  | 2 / 0 | reuses existing column |
| `tpa` | tpa | VARCHAR(191) |  | 2 / 0 |  |
| `policyNo` | policyNumber | VARCHAR(191) |  | 2 / 0 | reuses existing column |
| `claimNo` | claimNo | VARCHAR(191) |  | 2 / 0 |  |
| `preauthNo` | preauthNo | VARCHAR(191) |  | 2 / 0 |  |
| `preauthAmount` | preauthAmount | DECIMAL(14,2) |  | 2 / 0 |  |
| `claimed` | amount | DECIMAL(14,2) |  | 2 / 0 | reuses existing column |
| `approved` | approved | DECIMAL(14,2) |  | 2 / 0 |  |
| `deduction` | deduction | DECIMAL(14,2) |  | 2 / 0 |  |
| `settled` | settled | DECIMAL(14,2) |  | 2 / 0 |  |
| `tds` | tds | DECIMAL(14,2) |  | 2 / 0 |  |
| `patientShare` | patientShare | DECIMAL(14,2) |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `remarks` | remarks | TEXT |  | 2 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 9 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 9 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 9 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 9 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 9 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 2 / 0 |  |
| `submittedAt` | submittedDate | DATETIME(3) |  | 1 / 0 | reuses existing column |
| `submittedBy` | submittedBy | VARCHAR(191) |  | 1 / 0 |  |
| `query` | query | VARCHAR(191) |  | 1 / 0 |  |
| `settledAt` | settledAt | DATETIME(3) |  | 1 / 0 |  |
| `settledBy` | settledBy | VARCHAR(191) |  | 1 / 0 |  |
| `settlementRef` | settlementRef | VARCHAR(191) |  | 1 / 0 |  |
| `toPatient` | toPatient | TINYINT(1) |  | 1 / 0 |  |
| `shortfall` | shortfall | DECIMAL(14,2) |  | 1 / 0 |  |

### `vendorBills` → `finance_vendor_bills`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 0 |  |
| `vendor` | vendor | VARCHAR(191) |  | 2 / 0 |  |
| `invoiceNo` | invoiceNo | VARCHAR(191) |  | 2 / 0 |  |
| `invoiceDate` | invoiceDate | DATE |  | 2 / 0 |  |
| `dueDate` | dueDate | DATE |  | 2 / 0 |  |
| `head` | head | VARCHAR(191) |  | 2 / 0 |  |
| `taxable` | taxable | DECIMAL(14,2) |  | 2 / 0 |  |
| `gstPct` | gstPct | DECIMAL(14,4) |  | 2 / 0 |  |
| `gst` | gst | DECIMAL(14,2) |  | 2 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 2 / 0 |  |
| `paid` | paid | DECIMAL(14,2) |  | 2 / 0 |  |
| `poNo` | poNo | VARCHAR(191) |  | 2 / 0 |  |
| `grnNo` | grnNo | VARCHAR(191) |  | 2 / 0 |  |
| `narration` | narration | TEXT |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 5 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 5 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 5 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 5 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 5 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 2 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 0 |  |
| `balance` | balance | DECIMAL(14,2) |  | 2 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 2 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 2 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 2 / 0 |  |

### `expenses` → `finance_expenses`

Primary key: `id` VARCHAR(191). Records: 2 in store, 0 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 2 / 0 |  |
| `date` | date | DATE | IDX | 2 / 0 |  |
| `head` | head | VARCHAR(191) |  | 2 / 0 |  |
| `payee` | payee | VARCHAR(191) |  | 2 / 0 |  |
| `taxable` | taxable | DECIMAL(14,2) |  | 2 / 0 |  |
| `gstPct` | gstPct | DECIMAL(14,4) |  | 2 / 0 |  |
| `gst` | gst | DECIMAL(14,2) |  | 2 / 0 |  |
| `amount` | amount | DECIMAL(14,2) |  | 2 / 0 |  |
| `mode` | mode | VARCHAR(191) |  | 2 / 0 |  |
| `accountId` | accountId | VARCHAR(191) | FK → finance_accounts | 2 / 0 | "" ⇄ NULL |
| `ref` | ref | VARCHAR(191) |  | 2 / 0 |  |
| `costCentreId` | costCentreId | VARCHAR(191) | REF → cost_centres | 2 / 0 | "" ⇄ NULL |
| `narration` | narration | TEXT |  | 2 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 4 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 4 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 4 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 4 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 4 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 2 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 2 / 0 |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | 1 / 0 |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | 1 / 0 |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | 1 / 0 |  |
| `paidAt` | paidAt | DATETIME(3) |  | 1 / 0 |  |
| `paidBy` | paidBy | VARCHAR(191) |  | 1 / 0 |  |
| `paymentRef` | paymentRef | VARCHAR(191) |  | 1 / 0 |  |
| `accountName` | accountName | VARCHAR(191) |  | 1 / 0 |  |

### `accounts` → `finance_accounts`

Primary key: `id` VARCHAR(191). Records: 2 in store, 2 in live-copy. Also writes to: `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 2 / 2 |  |
| `code` | code | VARCHAR(191) |  | 2 / 2 |  |
| `name` | name | VARCHAR(191) |  | 2 / 2 |  |
| `kind` | kind | VARCHAR(191) |  | 2 / 2 |  |
| `bankName` | bankName | VARCHAR(191) |  | 2 / 2 |  |
| `accountNo` | accountNo | VARCHAR(191) |  | 2 / 2 |  |
| `ifsc` | ifsc | VARCHAR(191) |  | 2 / 2 |  |
| `branch` | branch | VARCHAR(191) |  | 2 / 2 |  |
| `opening` | opening | DECIMAL(14,2) |  | 2 / 2 |  |
| `status` | status | VARCHAR(191) | IDX | 2 / 2 |  |
| `log` | record_logs.(one row per entry) |  |  | 2 / 2 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `bankTxns` → `finance_bank_transactions`

Primary key: `id` VARCHAR(191). Records: 14 in store, 1 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 14 / 1 |  |
| `no` | no | VARCHAR(191) | UQ | 14 / 1 |  |
| `accountId` | accountId | VARCHAR(191) | FK → finance_accounts | 14 / 1 |  |
| `date` | date | DATE | IDX | 14 / 1 |  |
| `kind` | kind | VARCHAR(191) |  | 14 / 1 |  |
| `inAmt` | inAmt | DECIMAL(14,2) |  | 14 / 1 |  |
| `mode` | mode | VARCHAR(191) |  | 14 / 1 |  |
| `refType` | refType | VARCHAR(191) |  | 14 / 1 |  |
| `refNo` | refNo | VARCHAR(191) |  | 14 / 1 |  |
| `narration` | narration | TEXT |  | 14 / 1 |  |
| `outAmt` | outAmt | DECIMAL(14,2) |  | 14 / 1 |  |
| `reconciled` | reconciled | TINYINT(1) |  | 14 / 1 |  |
| `by` | by | VARCHAR(191) |  | 14 / 1 |  |
| `at` | at | DATETIME(3) | IDX | 14 / 1 |  |
| `expected` | expected | DECIMAL(14,2) |  | 1 / 0 |  |
| `counted` | counted | DECIMAL(14,2) |  | 1 / 0 |  |
| `variance` | variance | DECIMAL(14,2) |  | 1 / 0 |  |

### `journals` → `finance_journals`

Primary key: `id` VARCHAR(191). Records: 28 in store, 3 in live-copy. Also writes to: `finance_journals_lines`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 28 / 3 |  |
| `no` | no | VARCHAR(191) | UQ | 28 / 3 |  |
| `date` | date | DATE | IDX | 28 / 3 |  |
| `narration` | narration | TEXT |  | 28 / 3 |  |
| `source` | source | VARCHAR(191) |  | 28 / 3 |  |
| `refNo` | refNo | VARCHAR(191) |  | 28 / 3 |  |
| `lines` | finance_journals_lines.(one row per element) |  |  | 28 / 3 | seq = array position |
| `lines[].code` | finance_journals_lines.code | VARCHAR(191) |  | 61 / 6 |  |
| `lines[].name` | finance_journals_lines.name | VARCHAR(191) |  | 61 / 6 |  |
| `lines[].type` | finance_journals_lines.type | VARCHAR(191) |  | 61 / 6 |  |
| `lines[].debit` | finance_journals_lines.debit | DECIMAL(14,2) |  | 61 / 6 |  |
| `lines[].credit` | finance_journals_lines.credit | DECIMAL(14,2) |  | 61 / 6 |  |
| `lines[].note` | finance_journals_lines.note | TEXT |  | 61 / 6 |  |
| `debit` | debit | DECIMAL(14,2) |  | 28 / 3 |  |
| `credit` | credit | DECIMAL(14,2) |  | 28 / 3 |  |
| `auto` | auto | TINYINT(1) |  | 28 / 3 |  |
| `by` | by | VARCHAR(191) |  | 28 / 3 |  |
| `role` | role | VARCHAR(191) |  | 28 / 3 |  |
| `at` | at | DATETIME(3) | IDX | 28 / 3 |  |

### `audit` → `finance_audit`

Primary key: `id` VARCHAR(191). Records: 56 in store, 5 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 56 / 5 |  |
| `at` | at | DATETIME(3) | IDX | 56 / 5 |  |
| `area` | area | VARCHAR(191) |  | 56 / 5 |  |
| `action` | action | VARCHAR(191) |  | 56 / 5 |  |
| `ref` | ref | VARCHAR(191) |  | 56 / 5 |  |
| `note` | note | TEXT |  | 56 / 5 |  |
| `by` | by | VARCHAR(191) |  | 56 / 5 |  |
| `role` | role | VARCHAR(191) |  | 56 / 5 |  |

### `counters` → `document_counters`

Records: 15 in store, 6 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `counters` | counterKey | VARCHAR(191) | PK | 1 / 1 | one row per key; module = 'finance' |
| `<key>` | value | INT |  | 15 / 6 | only ever increases |

## Pharmacy (`pharmacy.json`)

### `dispenses` → `pharmacy_dispenses`

Primary key: `id` VARCHAR(191). Records: 9 in store, 0 in live-copy. Also writes to: `pharmacy_dispenses_lines`, `pharmacy_dispenses_lines_batches`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 9 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 9 / 0 |  |
| `date` | date | DATE | IDX | 9 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 9 / 0 |  |
| `orderId` | orderId | VARCHAR(191) | REF → pharmacy_orders | 9 / 0 |  |
| `rxNo` | rxNo | VARCHAR(191) |  | 9 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 9 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | REF → staff | 9 / 0 |  |
| `prescriber` | prescriber | VARCHAR(191) |  | 9 / 0 |  |
| `registrationNo` | registrationNo | VARCHAR(191) |  | 9 / 0 |  |
| `lines` | pharmacy_dispenses_lines.(one row per element) |  |  | 9 / 0 | seq = array position |
| `lines[].index` | pharmacy_dispenses_lines.index | INT |  | 14 / 0 |  |
| `lines[].medicineId` | pharmacy_dispenses_lines.medicineId | VARCHAR(191) | REF → medicines | 14 / 0 |  |
| `lines[].itemId` | pharmacy_dispenses_lines.itemId | VARCHAR(191) | REF → inventory_items | 14 / 0 |  |
| `lines[].medicine` | pharmacy_dispenses_lines.medicine | VARCHAR(191) |  | 14 / 0 |  |
| `lines[].schedule` | pharmacy_dispenses_lines.schedule | VARCHAR(191) |  | 14 / 0 |  |
| `lines[].qty` | pharmacy_dispenses_lines.qty | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].unitPrice` | pharmacy_dispenses_lines.unitPrice | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].mrp` | pharmacy_dispenses_lines.mrp | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].gstPct` | pharmacy_dispenses_lines.gstPct | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].amount` | pharmacy_dispenses_lines.amount | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].taxable` | pharmacy_dispenses_lines.taxable | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].gst` | pharmacy_dispenses_lines.gst | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].batches` | pharmacy_dispenses_lines_batches.(one row per element) |  |  | 14 / 0 | seq = array position |
| `lines[].batches[].batchId` | pharmacy_dispenses_lines_batches.batchId | VARCHAR(191) | REF → inventory_batches | 15 / 0 |  |
| `lines[].batches[].batchNo` | pharmacy_dispenses_lines_batches.batchNo | VARCHAR(191) |  | 15 / 0 |  |
| `lines[].batches[].expiryDate` | pharmacy_dispenses_lines_batches.expiryDate | DATE |  | 15 / 0 |  |
| `lines[].batches[].qty` | pharmacy_dispenses_lines_batches.qty | DECIMAL(14,4) |  | 15 / 0 |  |
| `lines[].batches[].rate` | pharmacy_dispenses_lines_batches.rate | DECIMAL(14,4) |  | 15 / 0 |  |
| `lines[].cd` | pharmacy_dispenses_lines.(flattened: cd_*) |  |  | 14 / 0 | NULL columns when the object is absent |
| `lines[].cd.idProof` | pharmacy_dispenses_lines.cd_idProof | VARCHAR(191) |  | code only |  |
| `lines[].cd.idNumber` | pharmacy_dispenses_lines.cd_idNumber | VARCHAR(191) |  | code only |  |
| `lines[].cd.witness` | pharmacy_dispenses_lines.cd_witness | VARCHAR(191) |  | code only |  |
| `billId` | billId | VARCHAR(191) | FK → pharmacy_bills | 9 / 0 |  |
| `billNo` | billNo | VARCHAR(191) |  | 9 / 0 |  |
| `orderStatus` | orderStatus | VARCHAR(191) |  | 9 / 0 |  |
| `counselling` | counselling | VARCHAR(191) |  | 9 / 0 |  |
| `by` | by | VARCHAR(191) |  | 9 / 0 |  |
| `role` | role | VARCHAR(191) |  | 9 / 0 |  |

### `bills` → `pharmacy_bills`

Primary key: `id` VARCHAR(191). Records: 9 in store, 0 in live-copy. Also writes to: `pharmacy_bills_lines`, `pharmacy_bills_lines_batches`, `pharmacy_bills_payments`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 9 / 0 |  |
| `no` | no | VARCHAR(191) | UQ | 9 / 0 |  |
| `date` | date | DATE | IDX | 9 / 0 |  |
| `dispenseNo` | dispenseNo | VARCHAR(191) |  | 9 / 0 |  |
| `orderId` | orderId | VARCHAR(191) | REF → pharmacy_orders | 9 / 0 |  |
| `rxNo` | rxNo | VARCHAR(191) |  | 9 / 0 |  |
| `orderBillNo` | orderBillNo | VARCHAR(191) |  | 9 / 0 |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | 9 / 0 |  |
| `doctorId` | doctorId | VARCHAR(191) | REF → staff | 9 / 0 |  |
| `encounterId` | encounterId | VARCHAR(191) | REF → encounters | 9 / 0 | "" ⇄ NULL |
| `patientType` | patientType | VARCHAR(191) |  | 9 / 0 |  |
| `admissionId` | admissionId | VARCHAR(191) | REF → admissions | 9 / 0 | "" ⇄ NULL |
| `admissionNo` | admissionNo | VARCHAR(191) |  | 9 / 0 |  |
| `lines` | pharmacy_bills_lines.(one row per element) |  |  | 9 / 0 | seq = array position |
| `lines[].index` | pharmacy_bills_lines.index | INT |  | 14 / 0 |  |
| `lines[].medicineId` | pharmacy_bills_lines.medicineId | VARCHAR(191) | REF → medicines | 14 / 0 |  |
| `lines[].itemId` | pharmacy_bills_lines.itemId | VARCHAR(191) | REF → inventory_items | 14 / 0 |  |
| `lines[].medicine` | pharmacy_bills_lines.medicine | VARCHAR(191) |  | 14 / 0 |  |
| `lines[].schedule` | pharmacy_bills_lines.schedule | VARCHAR(191) |  | 14 / 0 |  |
| `lines[].qty` | pharmacy_bills_lines.qty | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].unitPrice` | pharmacy_bills_lines.unitPrice | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].mrp` | pharmacy_bills_lines.mrp | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].gstPct` | pharmacy_bills_lines.gstPct | DECIMAL(14,4) |  | 14 / 0 |  |
| `lines[].amount` | pharmacy_bills_lines.amount | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].taxable` | pharmacy_bills_lines.taxable | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].gst` | pharmacy_bills_lines.gst | DECIMAL(14,2) |  | 14 / 0 |  |
| `lines[].batches` | pharmacy_bills_lines_batches.(one row per element) |  |  | 14 / 0 | seq = array position |
| `lines[].batches[].batchId` | pharmacy_bills_lines_batches.batchId | VARCHAR(191) | REF → inventory_batches | 15 / 0 |  |
| `lines[].batches[].batchNo` | pharmacy_bills_lines_batches.batchNo | VARCHAR(191) |  | 15 / 0 |  |
| `lines[].batches[].expiryDate` | pharmacy_bills_lines_batches.expiryDate | DATE |  | 15 / 0 |  |
| `lines[].batches[].qty` | pharmacy_bills_lines_batches.qty | DECIMAL(14,4) |  | 15 / 0 |  |
| `lines[].batches[].rate` | pharmacy_bills_lines_batches.rate | DECIMAL(14,4) |  | 15 / 0 |  |
| `lines[].cd` | pharmacy_bills_lines.(flattened: cd_*) |  |  | 14 / 0 | NULL columns when the object is absent |
| `lines[].cd.idProof` | pharmacy_bills_lines.cd_idProof | VARCHAR(191) |  | code only |  |
| `lines[].cd.idNumber` | pharmacy_bills_lines.cd_idNumber | VARCHAR(191) |  | code only |  |
| `lines[].cd.witness` | pharmacy_bills_lines.cd_witness | VARCHAR(191) |  | code only |  |
| `gross` | gross | DECIMAL(14,2) |  | 9 / 0 |  |
| `discountPct` | discountPct | DECIMAL(14,4) |  | 9 / 0 |  |
| `discount` | discount | DECIMAL(14,2) |  | 9 / 0 |  |
| `net` | net | DECIMAL(14,2) |  | 9 / 0 |  |
| `paid` | paid | DECIMAL(14,2) |  | 9 / 0 |  |
| `returned` | returned | DECIMAL(14,2) |  | 9 / 0 |  |
| `refunded` | refunded | DECIMAL(14,2) |  | 9 / 0 |  |
| `balance` | balance | DECIMAL(14,2) |  | 9 / 0 |  |
| `payments` | pharmacy_bills_payments.(one row per element) |  |  | 9 / 0 | seq = array position |
| `payments[].at` | pharmacy_bills_payments.at | DATETIME(3) |  | 3 / 0 |  |
| `payments[].mode` | pharmacy_bills_payments.mode | VARCHAR(191) |  | 3 / 0 |  |
| `payments[].amount` | pharmacy_bills_payments.amount | DECIMAL(14,2) |  | 3 / 0 |  |
| `payments[].ref` | pharmacy_bills_payments.ref | VARCHAR(191) |  | 3 / 0 |  |
| `payments[].by` | pharmacy_bills_payments.by | VARCHAR(191) |  | 3 / 0 |  |
| `status` | status | VARCHAR(191) | IDX | 9 / 0 |  |
| `createdAt` | createdAt | DATETIME(3) |  | 9 / 0 |  |
| `createdBy` | createdBy | VARCHAR(191) |  | 9 / 0 |  |
| `log` | record_logs.(one row per entry) |  |  | 9 / 0 | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | 12 / 0 |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | 12 / 0 |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | 12 / 0 |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | 12 / 0 |  |
| `log[].note` | record_logs.note | TEXT |  | 12 / 0 |  |
| `dispenseId` | dispenseId | VARCHAR(191) | FK → pharmacy_dispenses | 9 / 0 |  |
| `refundDue` | refundDue | DECIMAL(14,2) |  | 3 / 0 |  |

### `returns` → `pharmacy_returns`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy. Also writes to: `pharmacy_returns_lines`, `record_logs`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | code only |  |
| `no` | no | VARCHAR(191) | UQ | code only |  |
| `date` | date | DATE | IDX | code only |  |
| `billId` | billId | VARCHAR(191) | FK → pharmacy_bills | code only |  |
| `billNo` | billNo | VARCHAR(191) |  | code only |  |
| `rxNo` | rxNo | VARCHAR(191) |  | code only |  |
| `patientId` | patientId | VARCHAR(191) | REF → patients | code only |  |
| `reason` | reason | TEXT |  | code only |  |
| `remarks` | remarks | TEXT |  | code only |  |
| `amount` | amount | DECIMAL(14,2) |  | code only |  |
| `status` | status | VARCHAR(191) | IDX | code only |  |
| `createdAt` | createdAt | DATETIME(3) |  | code only |  |
| `createdBy` | createdBy | VARCHAR(191) |  | code only |  |
| `decidedBy` | decidedBy | VARCHAR(191) |  | code only |  |
| `decidedAt` | decidedAt | DATETIME(3) |  | code only |  |
| `decisionRemarks` | decisionRemarks | TEXT |  | code only |  |
| `lines` | pharmacy_returns_lines.(one row per element) |  |  | code only | seq = array position |
| `lines[].line` | pharmacy_returns_lines.line | INT |  | code only |  |
| `lines[].medicine` | pharmacy_returns_lines.medicine | VARCHAR(191) |  | code only |  |
| `lines[].itemId` | pharmacy_returns_lines.itemId | VARCHAR(191) | REF → inventory_items | code only |  |
| `lines[].batchId` | pharmacy_returns_lines.batchId | VARCHAR(191) | REF → inventory_batches | code only |  |
| `lines[].batchNo` | pharmacy_returns_lines.batchNo | VARCHAR(191) |  | code only |  |
| `lines[].expiryDate` | pharmacy_returns_lines.expiryDate | DATE |  | code only |  |
| `lines[].rate` | pharmacy_returns_lines.rate | DECIMAL(14,4) |  | code only |  |
| `lines[].qty` | pharmacy_returns_lines.qty | DECIMAL(14,4) |  | code only |  |
| `lines[].condition` | pharmacy_returns_lines.condition | VARCHAR(191) |  | code only |  |
| `lines[].unitRefund` | pharmacy_returns_lines.unitRefund | DECIMAL(14,4) |  | code only |  |
| `lines[].amount` | pharmacy_returns_lines.amount | DECIMAL(14,2) |  | code only |  |
| `log` | record_logs.(one row per entry) |  |  | code only | listName = 'log' |
| `log[].at` | record_logs.at | DATETIME(3) |  | code only |  |
| `log[].by` | record_logs.by | VARCHAR(191) |  | code only |  |
| `log[].role` | record_logs.role | VARCHAR(191) |  | code only |  |
| `log[].action` | record_logs.action | VARCHAR(191) |  | code only |  |
| `log[].note` | record_logs.note | TEXT |  | code only |  |

### `cdChecks` → `pharmacy_cd_checks`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | code only |  |
| `date` | date | DATE | IDX | code only |  |
| `at` | at | DATETIME(3) | IDX | code only |  |
| `medId` | medId | VARCHAR(191) | REF → medicines | code only |  |
| `itemId` | itemId | VARCHAR(191) | REF → inventory_items | code only |  |
| `medicine` | medicine | VARCHAR(191) |  | code only |  |
| `schedule` | schedule | VARCHAR(191) |  | code only |  |
| `book` | book | DECIMAL(14,4) |  | code only |  |
| `physical` | physical | DECIMAL(14,4) |  | code only |  |
| `variance` | variance | DECIMAL(14,4) |  | code only |  |
| `witness` | witness | VARCHAR(191) |  | code only |  |
| `remarks` | remarks | TEXT |  | code only |  |
| `adjustmentNo` | adjustmentNo | VARCHAR(191) |  | code only |  |
| `by` | by | VARCHAR(191) |  | code only |  |
| `role` | role | VARCHAR(191) |  | code only |  |

### `awaiting` → `pharmacy_awaiting_stock`

Primary key: `id` VARCHAR(191). Records: 0 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | code only |  |
| `orderId` | orderId | VARCHAR(191) | REF → pharmacy_orders | code only |  |
| `index` | index | INT |  | code only |  |
| `itemId` | itemId | VARCHAR(191) | REF → inventory_items | code only |  |
| `prId` | prId | VARCHAR(191) | REF → purchase_requests | code only |  |
| `prNo` | prNo | VARCHAR(191) |  | code only |  |
| `at` | at | DATETIME(3) | IDX | code only |  |
| `by` | by | VARCHAR(191) |  | code only |  |

### `audit` → `pharmacy_audit`

Primary key: `id` VARCHAR(191). Records: 24 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `id` | id | VARCHAR(191) | PK | 24 / 0 |  |
| `at` | at | DATETIME(3) | IDX | 24 / 0 |  |
| `by` | by | VARCHAR(191) |  | 24 / 0 |  |
| `role` | role | VARCHAR(191) |  | 24 / 0 |  |
| `area` | area | VARCHAR(191) |  | 24 / 0 |  |
| `action` | action | VARCHAR(191) |  | 24 / 0 |  |
| `ref` | ref | VARCHAR(191) |  | 24 / 0 |  |
| `note` | note | TEXT |  | 24 / 0 |  |

### `counters` → `document_counters`

Records: 2 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `counters` | counterKey | VARCHAR(191) | PK | 1 / 1 | one row per key; module = 'pharmacy' |
| `<key>` | value | INT |  | 2 / 0 | only ever increases |

### `links` → `pharmacy_medicine_settings`

Records: 24 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `links` | medicineId | VARCHAR(191) | PK, REF → medicines | 1 / 1 | object key |
| `<key>` | itemId | VARCHAR(191) | REF → inventory_items | 24 / 0 |  |

### `meta` → `pharmacy_medicine_settings`

Records: 24 in store, 0 in live-copy.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `meta` | medicineId | VARCHAR(191) | PK, REF → medicines | 1 / 1 | object key |
| `<key>` | (one row per key) |  |  | 24 / 0 |  |
| `<key>.schedule` | schedule | VARCHAR(191) |  | 24 / 0 |  |
| `<key>.mrp` | mrp | DECIMAL(14,2) |  | 24 / 0 |  |
| `<key>.rack` | rack | VARCHAR(191) |  | 24 / 0 |  |
| `<key>.storage` | storage | VARCHAR(191) |  | 24 / 0 |  |

### `grnMoves` → `pharmacy_grn_moves`

Records: 4 in store, 0 in live-copy. Also writes to: `pharmacy_grn_move_items`.

| JSON path | MySQL column | Type | Key | Rows store / live | Note |
|---|---|---|---|---|---|
| `grnMoves` | grnId | VARCHAR(191) | PK, REF → grns | 1 / 1 | object key |
| `<key>` | (one row per key) |  |  | 4 / 0 |  |
| `<key>.transferNo` | transferNo | VARCHAR(191) |  | 4 / 0 |  |
| `<key>.at` | at | DATETIME(3) |  | 4 / 0 |  |
| `<key>.by` | by | VARCHAR(191) |  | 4 / 0 |  |
| `<key>.qty` | qty | DECIMAL(14,4) |  | 4 / 0 |  |
| `<key>.itemIds` | pharmacy_grn_move_items.(one row per element) |  |  | 4 / 0 |  |
| `<key>.itemIds[]` | pharmacy_grn_move_items.itemId | VARCHAR(191) | REF → inventory_items | 7 / 0 |  |
