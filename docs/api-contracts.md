# API contracts

What the frontend sends and what the backend answers. The tables come from recorded requests against the backend, so optional parameters that were not part of that recording can be missing.

## Rules for every endpoint

- Base address: `http://localhost:5000/api` in development, `/api` in production.
- Login: `Authorization: Bearer <token>` from `POST /auth/login`, valid for 7 days. Not needed for `/health`, `/auth/login` and `/auth/dummy-logins`. Doctors and nurses whose login was made in Hospital Administration use the same `/auth/login`.
- Errors: `{ "error": "message for the user" }`. 400 invalid input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict or still in use, 500 server error, 503 database or table missing.
- Lists take `page` and `limit` (at most 1000).
- Decimal amounts are text, for example `"1200.50"` followed by zeros.

## Roles

| Role | Limits |
|---|---|
| Admin (role or department is superadmin, super admin, admin, administration or administrator) | May change `/hospital/*` and create admin accounts |
| Doctor | Sees only their own patients and appointments. Cannot register, edit or delete patients, or book appointments. Only doctors can finish a consultation and send lab or admission requests |
| Everyone else who is logged in | All other endpoints |

## /api/store

The shared data of the browser modules: `hospital-admin`, `hr`, `inventory`, `finance`, `pharmacy`.

| Request | Answer |
|---|---|
| `GET /store/versions` | `{ "<module>": number }` |
| `GET /store/:module` | `{ version, updatedAt, data }` |
| `POST /store/:module/init` with `{ data }` | `{ version }`, or 409 with the current document if there already is one |
| `POST /store/:module/patch` with `{ baseVersion, ops }` | `{ version }`, plus `data` when somebody else saved in between |

Every address needs a login (401) and the right department (403). `versions` lists only the modules this login may see; `access: "read"` in a document means it may not be changed. `init` is for administrators. Rules: `backend/src/services/storeAccess.ts`.

| Department | hospital-admin | hr | inventory | finance | pharmacy |
|---|---|---|---|---|---|
| Administrator | change | change | change | change | change |
| Doctor, nurse, reception, diagnostics, OT | change, not the masters | - | see | billed or not only | medicine links only |
| Pharmacy | change, not the masters | - | change | - | change |
| Inventory | see, no patients | - | change | - | - |
| Finance | see | - | - | change | see |
| HR | departments and staff, no patients | change | - | - | - |
| All others | see, no patients | - | - | - | - |

Lists a login may not see arrive empty. Password hashes are never sent (`***`), and only an administrator can change a staff login.

Operations: `{t:"set",k,v}`, `{t:"drop",k}`, `{t:"rows",k,up,del}` (matched by id), `{t:"keys",k,up,del}` (`counters` never go down).

## Endpoints

### /api/ambulances

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/ambulances` | query: search | 200 `{ ambulances: [{ id, name, registrationNumber, driverName, driverPhone, status, location, lastUpdated, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/ambulances` | body: name, registrationNumber, driverName, driverPhone, location | 201 `{ id, name, registrationNumber, driverName, driverPhone, status, location, lastUpdated, createdAt, updatedAt }` |
| `PUT /api/ambulances/:id` | body: status | 200 `{ id, name, registrationNumber, driverName, driverPhone, status, location, lastUpdated, createdAt, updatedAt }` |
| `GET /api/ambulances/:id` | – | 200 `{ id, name, registrationNumber, driverName, driverPhone, status, location, lastUpdated, createdAt, updatedAt }` |
| `PATCH /api/ambulances/:id/status` | body: status | 200 `{ id, name, registrationNumber, driverName, driverPhone, status, location, lastUpdated, createdAt, updatedAt }` |
| `DELETE /api/ambulances/:id` | – | 200 `{ message }` |

### /api/appointments

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/appointments` | query: limit, status, doctorId, patientId, startDate, endDate | 200 `{ appointments: [{ id, doctorId, patientId, date, time, status, notes, createdAt, updatedAt, roomId, tokenNumber, department, visitType, doctorName, patientName, patientEmail, patientPhone, labTestStatus, admissionStatus, prescriptionStatus, patient: {…}, doctor: {…} }], total, page, limit }` |
| `GET /api/appointments/:id` | – | 200 `{ id, doctorId, patientId, date, time, status, notes, createdAt, updatedAt, roomId, tokenNumber, department, visitType, doctorName, specialization, patientName, prescriptionStatus }` |
| `POST /api/appointments` | body: doctorId, patientId, date, time, department, visitType | 201 `{ id, doctorId, patientId, date, time, status, notes, createdAt, updatedAt, roomId, tokenNumber, department, visitType }` |
| `POST /api/appointments/create` | body: doctorId, patientId, date, time, notes | 201 `{ success, appointment: { id, doctorId, patientId, date, time, status, notes, createdAt, updatedAt, roomId, tokenNumber, department, visitType, doctorName, specialization, patientName }, message }` |
| `PUT /api/appointments/:id` | body: status, roomId, time | 200 `{ id, doctorId, patientId, date, time, status, notes, createdAt, updatedAt, roomId, tokenNumber, department, visitType }` |
| `DELETE /api/appointments/:id` | – | 200 `{ message }` |

### /api/attendance

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/attendance` | query: status | 200 `{ attendance: [{ id, staffId, checkIn, checkOut, hours, status, date, createdAt, updatedAt, firstName, lastName, email, department, staff: {…} }], total, page, limit }` |
| `POST /api/attendance` | body: staffId, date, status, checkIn, hours | 201 `{ id, staffId, checkIn, checkOut, hours, status, date, createdAt, updatedAt }` |
| `PUT /api/attendance/:id` | body: hours | 200 `{ id, staffId, checkIn, checkOut, hours, status, date, createdAt, updatedAt }` |
| `GET /api/attendance/:id` | – | 200 `{ id, staffId, checkIn, checkOut, hours, status, date, createdAt, updatedAt }` |
| `DELETE /api/attendance/:id` | – | 200 `{ message }` |

### /api/auth

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/auth/dummy-logins` | – | 200 `[{ id, email, role, department }]` |
| `POST /api/auth/register` | administrators only, others get 403; body: name, email, password, role, department, specialization, phone | 201 `{ token, user: { id, name, email, role, department, doctorId } }` |
| `POST /api/auth/login` | body: email, password | 200 `{ token, user: { id, name, email, role, department, doctorId } }` |
| `GET /api/auth/profile` | – | 200 `{ id, name, email, role, department, doctorId, avatar }` |
| `PUT /api/auth/profile` | body: name, avatar | 200 `{ id, name, email, role, department, doctorId, avatar }` |
| `POST /api/auth/change-password` | body: oldPassword, newPassword | 200 `{ message }` |

### /api/bed-status

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/bed-status` | – | 200 `{ summary: { totalBeds, occupied, available, reserved, outOfService, occupancyRate }, departments: [{ department, rooms: [{…}], totalBeds, occupied, available, reserved, outOfService, occupancyRate }], rooms: [{ id, roomNumber, roomType, department, floor, status, capacity, allotmentId, patientId, patientName, patientPhone, attendingDoctor, allotmentDate, expectedDischargeDate, bed, paymentMethod }] }` |
| `GET /api/bed-status/department/:dept` | – | 200 `{ department, rooms: [{ id, roomNumber, roomType, department, floor, status, capacity, allotmentId, patientId, patientName, patientPhone, attendingDoctor, allotmentDate, expectedDischargeDate, bed, paymentMethod }] }` |

### /api/blood-bank

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/blood-bank` | query: search | 200 `{ inventory: [{ id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt }], total, page, limit }` |
| `GET /api/blood-bank/blood-stock` | – | 200 `{ success, data: [{ id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt }], stats: { A+: { units, count } }, total }` |
| `GET /api/blood-bank/blood-donors` | – | 200 `{ success, data: [{ id, name, bloodType, contact, email, lastDonation, nextEligible, totalDonations, status, dateOfBirth, gender, address, city, phoneNumber, createdAt, updatedAt }], total }` |
| `GET /api/blood-bank/blood-issues` | – | 200 `{ success, data: [], total }` |
| `POST /api/blood-bank/blood-stock` | body: bloodType, quantity, collectionDate, expiryDate | 201 `{ success, data: { id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt } }` |
| `POST /api/blood-bank` | body: bloodType, quantity, collectionDate, donorId | 201 `{ success, data: { id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt } }` |
| `PUT /api/blood-bank/blood-stock/:id` | body: quantity, notes | 200 `{ success, data: { id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt } }` |
| `PUT /api/blood-bank/:id` | body: status | 200 `{ success, data: { id, unitId, bloodType, donorId, quantity, screeningComplete, processingComplete, collectionDate, expiryDate, sourceType, collectionLocation, status, notes, createdAt, updatedAt } }` |
| `POST /api/blood-bank/blood-donors` | body: name, bloodType, contact, email, dateOfBirth | 201 `{ success, data: { id, name, bloodType, contact, email, lastDonation, nextEligible, totalDonations, status, dateOfBirth, gender, address, city, phoneNumber, createdAt, updatedAt } }` |
| `POST /api/blood-bank/blood-issues` | body: bloodType, units, recipient | 201 `{ success, data: { id, issueId, recipient, recipientId, bloodType, bloodUnitId, units, issueDate, requestingDoctor, purpose, department, status, notes, createdAt, updatedAt } }` |
| `POST /api/blood-bank/blood-issues/:id/fulfill` | – | 200 `{ success, message }` |
| `PUT /api/blood-bank/blood-issues/:id` | body: status | 200 `{ success, data: { id, issueId, recipient, recipientId, bloodType, bloodUnitId, units, issueDate, requestingDoctor, purpose, department, status, notes, createdAt, updatedAt } }` |
| `DELETE /api/blood-bank/blood-issues/:id` | – | 200 `{ success, message }` |
| `DELETE /api/blood-bank/blood-stock/:id` | – | 200 `{ success, message }` |
| `DELETE /api/blood-bank/:id` | – | 200 `{ success, message }` |

### /api/consents

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/consents` | query: search, limit, patientId | 200 `{ success, forms: [{ id, formId, formName, version, patientId, signedDate, expiryDate, signedBy, status, createdAt, updatedAt, patientName, patientUHID }], total }` |
| `GET /api/consents/:id/audit` | – | 200 `{ success, logs: [{ id, consentFormId, action, timestamp }] }` |

### /api/dashboard

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/dashboard/stats` | – | 200 `{ totalDoctors, totalPatients, totalAppointments, pendingAppointments, totalRevenue }` |
| `GET /api/dashboard/recent-appointments` | – | 200 `[{ id, date, status, notes, doctor: { name }, patient: { name } }]` |
| `GET /api/dashboard/revenue-chart` | – | 200 `[{ name, value }]` |
| `GET /api/dashboard/patient-growth` | – | 200 `[{ name, value }]` |
| `GET /api/dashboard/reception` | – | 200 `{ stats: { opd: { count, percent }, ipd: { count, percent }, appointments: { count, percent }, walkins: { count, percent }, discharges: { count, percent }, revenue: { amount, percent } }, queue: { opd: [], billing: [] }, appointmentsList: [], bedAvailability: { general: { total, available }, private: { total, available }, deluxe: { total, available }, nicu: { total, available }, icu: { total, available } }, walkInVsAppointments: [{ day, walkIn, appointments }], opdByDepartment: [], recentRegistrations: [{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress }], paymentCollection: { total, opd, ipd, pharmacy, other }, footerStats: { totalPatients, male: { count, percent }, female: { count, percent }, activeStaff, avgWaitTime } }` |

### /api/departments

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/departments` | query: limit, search, status | 200 `{ departments: [{ id, name, head, location, staffCount, services, status, description, createdAt, updatedAt, doctorsCount, appointmentsToday }], total, page, limit }` |
| `GET /api/departments/doctors/list` | query: departmentId | 200 `[{ id, name, specialization, email, departmentId }]` |
| `GET /api/departments/statistics/summary` | – | 200 `{ totalDepartments, activeDepartments, totalStaff, totalServices }` |
| `GET /api/departments/services` | query: limit, status | 200 `{ services: [{ id, name, departmentId, type, duration, price, description, status, createdAt, updatedAt }], total, page, limit }` |
| `GET /api/departments/:id` | – | 200 `{ id, name, head, location, staffCount, services, status, description, createdAt, updatedAt, assignedDoctors: [] }` |
| `POST /api/departments/services` | body: name, departmentId, type, duration, price | 201 `{ id, name, departmentId, type, duration, price, description, status, createdAt, updatedAt }` |
| `PUT /api/departments/services/:id` | body: price | 200 `{ id, name, departmentId, type, duration, price, description, status, createdAt, updatedAt }` |
| `GET /api/departments/services/:id` | – | 200 `{ id, name, departmentId, type, duration, price, description, status, createdAt, updatedAt }` |
| `DELETE /api/departments/services/:id` | – | 200 `{ message }` |
| `POST /api/departments` | body: name, head, assignedDoctors | 201 `{ id, name, head, location, staffCount, services, status, description, createdAt, updatedAt }` |
| `PUT /api/departments/:id` | body: description, assignedDoctors | 200 `{ id, name, head, location, staffCount, services, status, description, createdAt, updatedAt }` |
| `DELETE /api/departments/:id` | – | 200 `{ message }` |

### /api/doctors

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/doctors` | query: page, limit, search | 200 `{ doctors: [{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId, patients }], total, page, limit }` |
| `GET /api/doctors/search` | query: search | 200 `{ success, doctors: [{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId, patients }] }` |
| `GET /api/doctors/available` | query: specialization | 200 `{ success, doctors: [{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId }] }` |
| `GET /api/doctors/:id` | – | 200 `{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId }` |
| `POST /api/doctors` | body: name, email, phone, specialization, experience, schedule, avatar, password, departmentId | 201 `{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId }` |
| `PUT /api/doctors/:id` | body: name, email, experience | 200 `{ id, name, email, phone, specialization, experience, schedule, avatar, createdAt, updatedAt, departmentId }` |
| `DELETE /api/doctors/:id` | – | 200 `{ message }` |

### /api/emergency-calls

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/emergency-calls` | – | 200 `{ emergencyCalls: [{ id, patientName, phone, location, emergencyType, priority, status, ambulanceId, callTime, notes, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/emergency-calls` | body: patientName, phone, location, emergencyType, callTime | 201 `{ id, patientName, phone, location, emergencyType, priority, status, ambulanceId, callTime, notes, createdAt, updatedAt }` |
| `PUT /api/emergency-calls/:id` | body: status | 200 `{ id, patientName, phone, location, emergencyType, priority, status, ambulanceId, callTime, notes, createdAt, updatedAt }` |
| `GET /api/emergency-calls/:id` | – | 200 `{ id, patientName, phone, location, emergencyType, priority, status, ambulanceId, callTime, notes, createdAt, updatedAt }` |
| `PATCH /api/emergency-calls/:id/status` | body: status | 200 `{ id, patientName, phone, location, emergencyType, priority, status, ambulanceId, callTime, notes, createdAt, updatedAt }` |
| `DELETE /api/emergency-calls/:id` | – | 200 `{ message }` |

### /api/health

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/health` | – | 200 `{ status, database, uptimeSeconds }` |

### /api/hospital

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/hospital/summary` | – | 200 `{ branches, buildings, floors, wards, rooms, beds, availableBeds, occupiedBeds }` |
| `GET /api/hospital/profile` | – | 200 `{ id, name, registrationNo, type, email, phone, website, address, city, state, pincode, gstNumber, establishedYear, totalBedCapacity, createdAt, updatedAt }` |
| `GET /api/hospital/:entity` | query: status, search, roomId, wardId, floorId | 200 `[{ id, floorId, name, code, wardType, department, nurseInCharge, status, createdAt, updatedAt, floorName, floorNumber, buildingName, roomCount, bedCount, occupiedBeds }]` |
| `PUT /api/hospital/profile` | body: name, email, establishedYear, totalBedCapacity | 200 `{ id, name, registrationNo, type, email, phone, website, address, city, state, pincode, gstNumber, establishedYear, totalBedCapacity, createdAt, updatedAt }` |
| `POST /api/hospital/:entity` | body: name, code, city, branchId, totalFloors, buildingId, floorNumber, floorId, wardType, wardId, roomNumber, roomType, department, capacity, pricePerDay | 201 `{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }` |
| `PUT /api/hospital/:entity/:id` | body: name, code, status, roomId, bedNumber, wardId, roomNumber, roomType, department, capacity, pricePerDay | 200 `{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }` |
| `DELETE /api/hospital/:entity/:id` | – | 200 `{ success }` |

### /api/insurance-claims

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/insurance-claims` | – | 200 `{ claims: [{ id, patientId, provider, policyNumber, type, amount, status, notes, submittedDate, createdAt, updatedAt, patient: {…} }], total, page, limit }` |
| `GET /api/insurance-claims/statistics/summary` | – | 200 `{ totalClaims, approvedAmount, pendingClaims, successRate }` |
| `POST /api/insurance-claims` | body: patientId, provider, policyNumber, type, amount | 201 `{ id, patientId, provider, policyNumber, type, amount, status, notes, submittedDate, createdAt, updatedAt, patient: { id, name } }` |
| `PUT /api/insurance-claims/:id` | body: status, amount | 200 `{ id, patientId, provider, policyNumber, type, amount, status, notes, submittedDate, createdAt, updatedAt, patient: { id, name } }` |
| `DELETE /api/insurance-claims/:id` | – | 200 `{ message }` |

### /api/inventory

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/inventory` | – | 200 `{ items: [], total, page, limit }` |
| `POST /api/inventory` | body: name, category, unitType, purchasePrice, sellingPrice, initialQuantity, expiryDate | 201 `{ id, name, category, description, unitType, supplier, purchaseDate, expiryDate, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, status, notes, createdAt, updatedAt }` |
| `PUT /api/inventory/:id` | body: initialQuantity, notes | 200 `{ id, name, category, description, unitType, supplier, purchaseDate, expiryDate, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, status, notes, createdAt, updatedAt }` |
| `GET /api/inventory/:id` | – | 200 `{ id, name, category, description, unitType, supplier, purchaseDate, expiryDate, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, status, notes, createdAt, updatedAt }` |
| `DELETE /api/inventory/:id` | – | 200 `{ message }` |

### /api/invoices

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/invoices` | query: status, limit, patientId | 200 `{ invoices: [{ id, patientId, amount, status, date, dueDate, notes, createdAt, updatedAt, patientName, patientPhone, patientBloodGroup, patient: {…} }], total, page, limit }` |
| `GET /api/invoices/:id` | – | 200 `{ id, patientId, amount, status, date, dueDate, notes, createdAt, updatedAt, patientName, patientPhone, patientEmail, patientAddress, patient: { name, phone, email, address } }` |
| `GET /api/invoices/:id/pdf` | – | 200 `string` |
| `POST /api/invoices` | body: patientId, amount, status, dueDate, notes | 201 `{ id, patientId, amount, status, date, dueDate, notes, createdAt, updatedAt }` |
| `PUT /api/invoices/:id` | body: amount, status | 200 `{ id, patientId, amount, status, date, dueDate, notes, createdAt, updatedAt }` |
| `DELETE /api/invoices/:id` | – | 200 `{ message }` |

### /api/medicines

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/medicines` | query: search, status | 200 `{ medicines: [{ id, name, genericName, category, medicineType, description, medicineForm, manufacturer, supplier, manufacturingDate, expiryDate, batchNumber, dosage, sideEffects, precautions, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight, status, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/medicines` | body: name, genericName, category, medicineType, medicineForm, purchasePrice, sellingPrice, initialQuantity, batchNumber, expiryDate, taxRate | 201 `{ id, name, genericName, category, medicineType, description, medicineForm, manufacturer, supplier, manufacturingDate, expiryDate, batchNumber, dosage, sideEffects, precautions, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight, status, createdAt, updatedAt }` |
| `POST /api/medicines/:id/add-stock` | body: addedQuantity, batchNumber, expiryDate, purchasePrice, supplier | 200 `{ id, name, genericName, category, medicineType, description, medicineForm, manufacturer, supplier, manufacturingDate, expiryDate, batchNumber, dosage, sideEffects, precautions, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight, status, createdAt, updatedAt }` |
| `PUT /api/medicines/:id` | body: initialQuantity, batchNumber, expiryDate, sellingPrice | 200 `{ id, name, genericName, category, medicineType, description, medicineForm, manufacturer, supplier, manufacturingDate, expiryDate, batchNumber, dosage, sideEffects, precautions, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight, status, createdAt, updatedAt }` |
| `GET /api/medicines/:id/batches` | – | 200 `[{ id, medicineId, batchNumber, expiryDate, purchasePrice, sellingPrice, quantity, createdAt, updatedAt }]` |
| `GET /api/medicines/:id` | – | 200 `{ id, name, genericName, category, medicineType, description, medicineForm, manufacturer, supplier, manufacturingDate, expiryDate, batchNumber, dosage, sideEffects, precautions, initialQuantity, reorderLevel, maximumLevel, purchasePrice, sellingPrice, taxRate, roomTemperature, frozen, refrigerated, protectFromLight, status, createdAt, updatedAt }` |
| `GET /api/medicines/:id/transactions` | – | 200 `[{ id, medicineId, type, quantity, previousStock, newStock, notes, createdAt }]` |
| `DELETE /api/medicines/:id` | – | 200 `{ message }` |

### /api/notifications

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/notifications` | – | 200 `{ notifications: [{ id, title, message, type, senderId, senderName, receiverId, department, isRead, createdAt, updatedAt }], unreadCount }` |
| `POST /api/notifications` | body: title, message, department, receiverId | 201 `{ id, title, message, type, senderId, senderName, receiverId, department, isRead, createdAt, updatedAt }` |
| `PATCH /api/notifications/:id/read` | – | 200 `{ id, title, message, type, senderId, senderName, receiverId, department, isRead, createdAt, updatedAt }` |
| `POST /api/notifications/mark-all-read` | – | 200 `{ message }` |
| `DELETE /api/notifications/:id` | – | 200 `{ message }` |

### /api/patient-documents

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/patient-documents` | query: type, search, limit, status, patientId | 200 `{ success, documents: [{ id, documentType, fileName, patientId, dateOfService, source, status, version, actions, createdAt, updatedAt, category, description, fileSize, tags, uploadedBy, patientName, patientUHID, patientGender, patientDob }], total }` |

### /api/patients

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/patients` | query: page, limit, search | 200 `{ patients: [{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress, lastVisitDate, lastVisitedDoctor, lastVisitedDepartment, age, lastVisit, doctor, doctorSpecialty, condition }], total, page, limit }` |
| `GET /api/patients/search` | query: name | 200 `{ success, patients: [{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress, lastVisitDate, lastVisitedDoctor, lastVisitedDepartment, age, lastVisit, doctor, doctorSpecialty, medicalHistory }] }` |
| `GET /api/patients/registration-meta` | – | 200 `{ recentRegistrations: [{ id, name, patientType, createdAt }], footerStats: { today, opd, ipd, emergency, returning: { count, percent }, new: { count, percent } } }` |
| `GET /api/patients/search-meta` | – | 200 `{ cards: [{ title, value, data: [], color }] }` |
| `GET /api/patients/demographics-stats` | – | 200 `{ success, stats: { totalRegistered, newToday, incompleteProfiles } }` |
| `GET /api/patients/dashboard` | query: patientId | 200 `{ success, data: { personal: { id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress }, contact: { phone, alternateMobile, email, landline, preferredContact, emergencyContactName, emergencyContactRel, emergencyContactMobile, emergencyContactAltMobile, emergencyContactAddress }, address: { address, city, district, state, country, pincode, sameAsCurrentAddress, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode }, insurance: { hasInsurance, insuranceProvider, policyNumber, tpaName, policyValidTill }, medicalProfile: {}, summaryStats: { totalVisits, opdVisits, ipdAdmissions, emergencyVisits, lastVisit, nextAppointment, outstandingAmount, lastPayment }, timeline: [{…}], visitHistory: [] } }` |
| `GET /api/patients/:id` | – | 200 `{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress }` |
| `POST /api/patients` | body: firstName, lastName, title, email, phone, dob, gender, city, hasInsurance, insuranceProvider, policyValidTill, mrn, junk | 201 `{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress }` |
| `PUT /api/patients/:id` | body: phone, status, history | 200 `{ id, name, email, phone, dob, gender, address, history, createdAt, updatedAt, specialization, doctorId, bloodGroup, status, city, state, pincode, tpaName, alternateMobile, annualIncome, country, emergencyContactMobile, emergencyContactName, emergencyContactRel, employerName, firstName, hasInsurance, idProofNumber, idProofType, idProofUrl, insuranceProvider, isVip, landline, language, lastName, maritalStatus, middleName, nationality, notes, occupation, patientType, photoUrl, policyDocumentUrl, policyNumber, policyRelation, policyValidTill, referralDoctor, referredBy, registrationType, religion, title, mrn, abhaId, birthPlace, education, primaryLanguage, secondaryLanguage, motherTongue, district, preferredContact, permanentAddress, permanentCity, permanentDistrict, permanentState, permanentCountry, permanentPincode, sameAsCurrentAddress, emergencyContactAltMobile, emergencyContactAddress }` |
| `DELETE /api/patients/:id` | – | 200 `{ message }` |

### /api/prescription-templates

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/prescription-templates` | query: search | 200 `{ templates: [{ id, name, category, medications, createdBy, lastUsed, usageCount, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/prescription-templates` | body: name, category, medicines | 201 `{ id, name, category, medications, createdBy, lastUsed, usageCount, createdAt, updatedAt }` |
| `PUT /api/prescription-templates/:id` | body: name, category, medicines | 200 `{ id, name, category, medications, createdBy, lastUsed, usageCount, createdAt, updatedAt }` |
| `GET /api/prescription-templates/:id` | – | 200 `{ id, name, category, medications, createdBy, lastUsed, usageCount, createdAt, updatedAt }` |
| `POST /api/prescription-templates/:id/use` | – | 200 `{ message, template: { id, name, category, medications, createdBy, lastUsed, usageCount, createdAt, updatedAt } }` |
| `DELETE /api/prescription-templates/:id` | – | 200 `{ message }` |

### /api/prescriptions

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/prescriptions` | query: patientId | 200 `{ prescriptions: [{ id, patientId, doctorId, prescriptionDate, prescriptionType, diagnosis, notesForPharmacist, status, medications, createdAt, updatedAt, patient: {…}, doctor: {…} }], total, page, limit }` |
| `POST /api/prescriptions` | body: patientId, doctorId, diagnosis, medications, notesForPharmacist | 201 `{ id, patientId, doctorId, prescriptionDate, prescriptionType, diagnosis, notesForPharmacist, status, medications, createdAt, updatedAt, patient: { id, name, gender, dob }, doctor: { id, name } }` |
| `GET /api/prescriptions/:id` | – | 200 `{ id, patientId, doctorId, prescriptionDate, prescriptionType, diagnosis, notesForPharmacist, status, medications, createdAt, updatedAt, patient: { id, name, gender, dob }, doctor: { id, name } }` |
| `PUT /api/prescriptions/:id` | body: status, medications | 200 `{ id, patientId, doctorId, prescriptionDate, prescriptionType, diagnosis, notesForPharmacist, status, medications, createdAt, updatedAt, patient: { id, name, gender, dob }, doctor: { id, name } }` |
| `DELETE /api/prescriptions/:id` | – | 200 `{ message }` |

### /api/records

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/records` | query: type, search, limit, appointmentId | 200 `{ records: [{ id, type, patientName, date, details, status, createdAt, updatedAt, doctorName, patientId, doctorId, appointmentId }], total, page, limit }` |
| `POST /api/records` | body: type, patientName, date, details, status | 201 `{ id, type, patientName, date, details, status, createdAt, updatedAt }` |
| `GET /api/records/:id` | – | 200 `{ id, type, patientName, date, details, status, createdAt, updatedAt }` |
| `PUT /api/records/:id` | body: details | 200 `{ id, type, patientName, date, details, status, createdAt, updatedAt }` |
| `PATCH /api/records/:id/status` | body: status | 200 `{ id, type, patientName, date, details, status, createdAt, updatedAt }` |
| `DELETE /api/records/:id` | – | 200 `{ message }` |

### /api/room-allotment

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/room-allotment/available` | – | 200 `{ success, rooms: [{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }] }` |
| `GET /api/room-allotment/allotments` | query: patientId | 200 `{ allotments: [{ id, patientId, patientName, patientPhone, roomId, attendingDoctor, emergencyContact, specialRequirements, allotmentDate, expectedDischargeDate, status, paymentMethod, insuranceDetails, additionalNotes, createdAt, updatedAt, bed, roomNumber, roomType, department, room: {…} }] }` |
| `GET /api/room-allotment/rooms` | – | 200 `{ rooms: [{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }], total }` |
| `GET /api/room-allotment/by-department/:dept` | – | 200 `{ department, totalRooms, occupied, available, rooms: [{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId, roomAllotments: [{…}] }] }` |
| `POST /api/room-allotment/rooms` | body: roomNumber, roomType, department, floor, capacity, pricePerDay, wifi | 201 `{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }` |
| `PUT /api/room-allotment/rooms/:id` | body: status | 200 `{ id, roomNumber, roomType, department, floor, capacity, pricePerDay, status, description, television, attachedBathroom, airConditioning, wheelchairAccessible, wifi, oxygenSupply, telephone, nursecallButton, additionalNotes, createdAt, updatedAt, ventilator, patientMonitor, wardId }` |
| `POST /api/room-allotment/allotments` | body: patientId, patientName, roomId, attendingDoctor, allotmentDate, bed, recordId | 201 `{ id, patientId, patientName, patientPhone, roomId, attendingDoctor, emergencyContact, specialRequirements, allotmentDate, expectedDischargeDate, status, paymentMethod, insuranceDetails, additionalNotes, createdAt, updatedAt, bed, roomNumber, roomType, department }` |
| `GET /api/room-allotment/allotments/:id` | – | 200 `{ id, patientId, patientName, patientPhone, roomId, attendingDoctor, emergencyContact, specialRequirements, allotmentDate, expectedDischargeDate, status, paymentMethod, insuranceDetails, additionalNotes, createdAt, updatedAt, bed, roomNumber, roomType, department, room: { id, roomNumber, roomType, department } }` |
| `PUT /api/room-allotment/allotments/:id` | body: expectedDischargeDate, additionalNotes, status | 200 `{ id, patientId, patientName, patientPhone, roomId, attendingDoctor, emergencyContact, specialRequirements, allotmentDate, expectedDischargeDate, status, paymentMethod, insuranceDetails, additionalNotes, createdAt, updatedAt, bed, roomNumber, roomType, department }` |
| `DELETE /api/room-allotment/allotments/:id` | – | 200 `{ message }` |
| `DELETE /api/room-allotment/rooms/:id` | – | 200 `{ message }` |

### /api/specializations

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/specializations` | query: search | 200 `{ specializations: [{ id, name, description, department, doctorCount, status, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/specializations` | body: name, department | 201 `{ id, name, description, department, doctorCount, status, createdAt, updatedAt }` |
| `PUT /api/specializations/:id` | body: name, department, doctorCount | 200 `{ id, name, description, department, doctorCount, status, createdAt, updatedAt }` |
| `GET /api/specializations/:id` | – | 200 `{ id, name, description, department, doctorCount, status, createdAt, updatedAt }` |
| `DELETE /api/specializations/:id` | – | 200 `{ message }` |

### /api/staff

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/staff` | query: status, search | 200 `{ staff: [{ id, firstName, lastName, email, phone, dateOfBirth, gender, address, city, postalCode, country, emergencyContact, emergencyPhone, relationship, roleId, department, joinedDate, status, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/staff` | body: firstName, lastName, email, phone, dateOfBirth, gender, department, joinedDate | 201 `{ id, firstName, lastName, email, phone, dateOfBirth, gender, address, city, postalCode, country, emergencyContact, emergencyPhone, relationship, roleId, department, joinedDate, status, createdAt, updatedAt }` |
| `PUT /api/staff/:id` | body: city | 200 `{ id, firstName, lastName, email, phone, dateOfBirth, gender, address, city, postalCode, country, emergencyContact, emergencyPhone, relationship, roleId, department, joinedDate, status, createdAt, updatedAt }` |
| `GET /api/staff/:id` | – | 200 `{ id, firstName, lastName, email, phone, dateOfBirth, gender, address, city, postalCode, country, emergencyContact, emergencyPhone, relationship, roleId, department, joinedDate, status, createdAt, updatedAt }` |
| `DELETE /api/staff/:id` | – | 200 `{ message }` |

### /api/suppliers

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/suppliers` | query: search | 200 `[{ id, name, category, contact, email, phone, location, rating, status, description, contactPerson, createdAt, updatedAt }]` |
| `POST /api/suppliers` | body: name, category, contact, email, rating | 201 `{ id, name, category, contact, email, phone, location, rating, status, description, contactPerson, createdAt, updatedAt }` |
| `PUT /api/suppliers/:id` | body: phone | 200 `{ id, name, category, contact, email, phone, location, rating, status, description, contactPerson, createdAt, updatedAt }` |
| `GET /api/suppliers/:id` | – | 200 `{ id, name, category, contact, email, phone, location, rating, status, description, contactPerson, createdAt, updatedAt }` |
| `DELETE /api/suppliers/:id` | – | 200 `{ message }` |

### /api/transfers

| Request | Parameters | Answer |
|---|---|---|
| `GET /api/transfers` | query: search, status, toDept, fromDate, toDate | 200 `{ transfers: [{ id, transferId, patientId, patientName, patientUhid, ipdNo, fromDepartment, fromRoom, fromBed, toDepartment, toRoom, toBed, reason, transferBy, status, notes, transferDate, completedDate, createdAt, updatedAt }], total, page, limit }` |
| `POST /api/transfers` | body: patientName, fromDepartment, toDepartment, transferDate | 201 `{ id, transferId, patientId, patientName, patientUhid, ipdNo, fromDepartment, fromRoom, fromBed, toDepartment, toRoom, toBed, reason, transferBy, status, notes, transferDate, completedDate, createdAt, updatedAt }` |
| `GET /api/transfers/:id` | – | 200 `{ id, transferId, patientId, patientName, patientUhid, ipdNo, fromDepartment, fromRoom, fromBed, toDepartment, toRoom, toBed, reason, transferBy, status, notes, transferDate, completedDate, createdAt, updatedAt }` |
| `PUT /api/transfers/:id` | body: status, toRoom | 200 `{ id, transferId, patientId, patientName, patientUhid, ipdNo, fromDepartment, fromRoom, fromBed, toDepartment, toRoom, toBed, reason, transferBy, status, notes, transferDate, completedDate, createdAt, updatedAt }` |
| `DELETE /api/transfers/:id` | – | 200 `{ message }` |
