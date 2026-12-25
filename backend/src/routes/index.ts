import { Router } from 'express';
import * as store from '../controllers/store.controller';
import { authenticate } from '../middleware/auth';
import { clinicalRoutes } from './clinical.routes';
import { hospitalRoutes } from './hospital.routes';
import { authRoutes } from './auth.routes';
import { officeRoutes } from './office.routes';
import { pharmacyRoutes } from './pharmacy.routes';

export const apiRoutes = Router();

apiRoutes.use('/auth', authRoutes);

const storeRoutes = Router().use(store.noStore, authenticate, store.requireActiveStaff);
storeRoutes.get('/versions', store.versions);
storeRoutes.get('/:module', store.read);
storeRoutes.post('/:module/init', store.initialise);
storeRoutes.post('/:module/patch', store.patch);
apiRoutes.use('/store', storeRoutes);

const PROTECTED = ['doctors', 'patients', 'appointments', 'prescriptions', 'prescription-templates', 'records', 'consents', 'patient-documents',
  'room-allotment', 'bed-status', 'transfers', 'departments', 'hospital', 'specializations', 'ambulances', 'emergency-calls', 'blood-bank',
  'medicines', 'inventory', 'suppliers', 'pharmacy', 'invoices', 'insurance-claims', 'staff', 'attendance', 'notifications', 'dashboard'];
apiRoutes.use(PROTECTED.map((path) => `/${path}`), authenticate);
apiRoutes.use(clinicalRoutes, hospitalRoutes, pharmacyRoutes, officeRoutes);
