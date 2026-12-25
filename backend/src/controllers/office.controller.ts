import * as attendance from '../services/attendance.service';
import * as dashboard from '../services/dashboard.service';
import * as notifications from '../services/notification.service';
import * as files from '../services/patientFile.service';
import * as records from '../services/record.service';
import { created, respond } from '../utils/http';

export const listRecords = respond((req) => records.list(req.query));
export const getRecord = respond((req) => records.get(req.params.id));
export const createRecord = created((req) => records.create(req.body));
export const updateRecord = respond((req) => records.update(req.params.id, req.body));
export const setRecordStatus = respond((req) => records.setStatus(req.params.id, req.body));
export const removeRecord = respond((req) => records.remove(req.params.id));

export const listAttendance = respond((req) => attendance.list(req.query));
export const getAttendance = respond((req) => attendance.get(req.params.id));
export const createAttendance = created((req) => attendance.create(req.body));
export const updateAttendance = respond((req) => attendance.update(req.params.id, req.body));
export const removeAttendance = respond((req) => attendance.remove(req.params.id));

export const listNotifications = respond((req) => notifications.list(req.user!));
export const createNotification = created((req) => notifications.create(req.body, req.user!));
export const markNotificationRead = respond((req) => notifications.markRead(req.params.id));
export const markAllNotificationsRead = respond((req) => notifications.markAllRead(req.user!));
export const removeNotification = respond((req) => notifications.remove(req.params.id));

export const consents = respond((req) => files.consents(req.query));
export const consentAudit = respond((req) => files.consentAudit(req.params.id));
export const documents = respond((req) => files.documents(req.query));

export const stats = respond((req) => dashboard.stats(req.user));
export const recentAppointments = respond((req) => dashboard.recentAppointments(req.user));
export const revenueChart = respond((req) => dashboard.revenueChart(req.user));
export const patientGrowth = respond((req) => dashboard.patientGrowth(req.user));
export const reception = respond(() => dashboard.reception());
