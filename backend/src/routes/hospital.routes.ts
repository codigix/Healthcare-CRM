import { Router } from 'express';
import * as hospital from '../controllers/hospital.controller';
import * as rooms from '../controllers/room.controller';
import * as resources from '../models/resources';
import { requireAdmin } from '../middleware/auth';
import { crudRoutes } from './crud.routes';

export const hospitalRoutes = Router();
const r = hospitalRoutes;

r.get('/room-allotment/available', rooms.available);
r.route('/room-allotment/allotments').get(rooms.listAllotments).post(rooms.createAllotment);
r.route('/room-allotment/allotments/:id').get(rooms.getAllotment).put(rooms.updateAllotment).delete(rooms.removeAllotment);
r.route('/room-allotment/rooms').get(rooms.listRooms).post(rooms.createRoom);
r.route('/room-allotment/rooms/:id').put(rooms.updateRoomStatus).delete(rooms.removeRoom);
r.get('/room-allotment/by-department/:dept', rooms.roomsByDepartment);
r.get('/bed-status', rooms.bedOverview);
r.get('/bed-status/department/:dept', rooms.bedsByDepartment);

r.route('/transfers').get(hospital.listTransfers).post(hospital.createTransfer);
r.route('/transfers/:id').get(hospital.getTransfer).put(hospital.updateTransfer).delete(hospital.removeTransfer);

r.use('/departments/services', crudRoutes(resources.services));
r.get('/departments/doctors/list', hospital.departmentDoctors);
r.get('/departments/statistics/summary', hospital.departmentStatistics);
r.route('/departments').get(hospital.listDepartments).post(hospital.createDepartment);
r.route('/departments/:id').get(hospital.getDepartment).put(hospital.updateDepartment).delete(hospital.removeDepartment);

const adminOnly = requireAdmin('Only administrators can change the hospital structure');
r.get('/hospital/summary', hospital.summary);
r.get('/hospital/profile', hospital.profile);
r.put('/hospital/profile', adminOnly, hospital.saveProfile);
r.get('/hospital/:entity', hospital.list);
r.post('/hospital/:entity', adminOnly, hospital.create);
r.put('/hospital/:entity/:id', adminOnly, hospital.update);
r.delete('/hospital/:entity/:id', adminOnly, hospital.remove);

r.use('/specializations', crudRoutes(resources.specializations));
r.use('/ambulances', crudRoutes(resources.ambulances));
r.use('/emergency-calls', crudRoutes(resources.emergencyCalls));
