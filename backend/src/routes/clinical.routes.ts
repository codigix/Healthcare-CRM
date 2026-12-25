import { Router } from 'express';
import * as appointments from '../controllers/appointment.controller';
import * as doctors from '../controllers/doctor.controller';
import * as office from '../controllers/office.controller';
import * as patients from '../controllers/patient.controller';
import * as prescriptions from '../controllers/prescription.controller';
import { denyDoctors } from '../middleware/auth';

export const clinicalRoutes = Router();
const r = clinicalRoutes;

r.get('/doctors/search', doctors.search);
r.get('/doctors/available', doctors.available);
r.route('/doctors').get(doctors.list).post(doctors.create);
r.route('/doctors/:id').get(doctors.get).put(doctors.update).delete(doctors.remove);

r.get('/patients/search', patients.search);
r.get('/patients/demographics-stats', patients.demographicsStats);
r.get('/patients/registration-meta', patients.registrationMeta);
r.get('/patients/search-meta', patients.searchMeta);
r.get('/patients/dashboard', patients.dashboard);
r.get('/patients', patients.list);
r.post('/patients', denyDoctors('Access denied: Doctors are not permitted to register patients. Patient profiles are created exclusively by the reception staff.'), patients.create);
r.get('/patients/:id', patients.get);
r.put('/patients/:id', denyDoctors('Access denied: Doctors are not permitted to update patient profiles.'), patients.update);
r.delete('/patients/:id', denyDoctors('Access denied: Doctors are not permitted to delete patient profiles.'), patients.remove);

const noBookingByDoctors = denyDoctors('Access denied: Doctors are not authorized to create appointments.');
r.post('/appointments/create', noBookingByDoctors, appointments.createWithNames);
r.get('/appointments', appointments.list);
r.post('/appointments', noBookingByDoctors, appointments.create);
r.route('/appointments/:id').get(appointments.get).put(appointments.update).delete(appointments.remove);
r.post('/appointments/:id/complete', appointments.complete);
r.post('/appointments/:id/send-lab-request', appointments.sendLabRequest);
r.post('/appointments/:id/send-admission-request', appointments.sendAdmissionRequest);

r.route('/prescriptions').get(prescriptions.list).post(prescriptions.create);
r.route('/prescriptions/:id').get(prescriptions.get).put(prescriptions.update).delete(prescriptions.remove);
r.route('/prescription-templates').get(prescriptions.listTemplates).post(prescriptions.createTemplate);
r.route('/prescription-templates/:id').get(prescriptions.getTemplate).put(prescriptions.updateTemplate).delete(prescriptions.removeTemplate);
r.post('/prescription-templates/:id/use', prescriptions.useTemplate);

r.route('/records').get(office.listRecords).post(office.createRecord);
r.route('/records/:id').get(office.getRecord).put(office.updateRecord).delete(office.removeRecord);
r.patch('/records/:id/status', office.setRecordStatus);
r.get('/consents', office.consents);
r.get('/consents/:id/audit', office.consentAudit);
r.get('/patient-documents', office.documents);
