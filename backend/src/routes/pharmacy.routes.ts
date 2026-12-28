import { Router } from 'express';
import * as blood from '../controllers/bloodBank.controller';
import * as pharmacy from '../controllers/pharmacy.controller';
import * as resources from '../models/resources';
import { crudRoutes } from './crud.routes';

export const pharmacyRoutes = Router();
const r = pharmacyRoutes;

r.route('/medicines').get(pharmacy.list).post(pharmacy.create);
r.route('/medicines/:id').get(pharmacy.get).put(pharmacy.update).delete(pharmacy.remove);
r.post('/medicines/:id/add-stock', pharmacy.addStock);
r.get('/medicines/:id/batches', pharmacy.batches);
r.get('/medicines/:id/transactions', pharmacy.transactions);
r.route('/pharmacy/refills').get(pharmacy.listRefills).post(pharmacy.createRefill);
r.put('/pharmacy/refills/:id', pharmacy.updateRefill);

r.use('/inventory', crudRoutes(resources.inventory));
r.use('/suppliers', crudRoutes(resources.suppliers));

r.route('/blood-bank/blood-stock').get(blood.stock).post(blood.createUnit);
r.route('/blood-bank/blood-stock/:id').put(blood.updateUnit).delete(blood.removeFromStock);
r.route('/blood-bank/blood-donors').get(blood.donors).post(blood.createDonor);
r.route('/blood-bank/blood-donors/:id').put(blood.updateDonor).delete(blood.removeDonor);
r.route('/blood-bank/blood-issues').get(blood.issues).post(blood.createIssue);
r.route('/blood-bank/blood-issues/:id').put(blood.updateIssue).delete(blood.removeIssue);
r.post('/blood-bank/blood-issues/:id/fulfill', blood.fulfillIssue);
r.route('/blood-bank').get(blood.listUnits).post(blood.createUnit);
r.route('/blood-bank/:id').get(blood.getUnit).put(blood.updateUnit).delete(blood.removeUnit);
