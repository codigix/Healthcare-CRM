import { Router } from 'express';
import * as billing from '../controllers/billing.controller';
import * as office from '../controllers/office.controller';
import * as resources from '../models/resources';
import { crudRoutes } from './crud.routes';

export const officeRoutes = Router();
const r = officeRoutes;

r.route('/invoices').get(billing.listInvoices).post(billing.createInvoice);
r.get('/invoices/:id/pdf', billing.invoicePdf);
r.route('/invoices/:id').get(billing.getInvoice).put(billing.updateInvoice).delete(billing.removeInvoice);
r.get('/insurance-claims/statistics/summary', billing.claimStatistics);
r.route('/insurance-claims').get(billing.listClaims).post(billing.createClaim);
r.route('/insurance-claims/:id').get(billing.getClaim).put(billing.updateClaim).delete(billing.removeClaim);

r.use('/staff', crudRoutes(resources.staff));
r.route('/attendance').get(office.listAttendance).post(office.createAttendance);
r.route('/attendance/:id').get(office.getAttendance).put(office.updateAttendance).delete(office.removeAttendance);

r.route('/notifications').get(office.listNotifications).post(office.createNotification);
r.post('/notifications/mark-all-read', office.markAllNotificationsRead);
r.patch('/notifications/:id/read', office.markNotificationRead);
r.delete('/notifications/:id', office.removeNotification);

r.get('/dashboard/stats', office.stats);
r.get('/dashboard/recent-appointments', office.recentAppointments);
r.get('/dashboard/revenue-chart', office.revenueChart);
r.get('/dashboard/patient-growth', office.patientGrowth);
r.get('/dashboard/reception', office.reception);
