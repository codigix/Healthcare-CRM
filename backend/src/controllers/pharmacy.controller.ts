import * as medicines from '../services/medicine.service';
import * as refills from '../services/refill.service';
import { created, respond } from '../utils/http';

export const list = respond((req) => medicines.list(req.query));
export const get = respond((req) => medicines.get(req.params.id));
export const create = created((req) => medicines.create(req.body));
export const update = respond((req) => medicines.update(req.params.id, req.body));
export const remove = respond((req) => medicines.remove(req.params.id));
export const addStock = respond((req) => medicines.addStock(req.params.id, req.body));
export const batches = respond((req) => medicines.batches(req.params.id));
export const transactions = respond((req) => medicines.transactions(req.params.id));

export const listRefills = respond(() => refills.list());
export const createRefill = created((req) => refills.create(req.body));
export const updateRefill = respond((req) => refills.update(req.params.id, req.body));
