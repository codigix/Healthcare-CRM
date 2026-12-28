import * as blood from '../services/bloodBank.service';
import { created, respond } from '../utils/http';

const removeStock = blood.removeUnit('Blood stock deleted');
const removeInventory = blood.removeUnit('Blood inventory deleted');

export const listUnits = respond((req) => blood.listUnits(req.query));
export const getUnit = respond((req) => blood.getUnit(req.params.id));
export const createUnit = created((req) => blood.createUnit(req.body));
export const updateUnit = respond((req) => blood.updateUnit(req.params.id, req.body));
export const removeUnit = respond((req) => removeInventory(req.params.id));
export const removeFromStock = respond((req) => removeStock(req.params.id));
export const stock = respond(() => blood.stock());
export const donors = respond(() => blood.donors());
export const createDonor = created((req) => blood.createDonor(req.body));
export const updateDonor = respond((req) => blood.updateDonor(req.params.id, req.body));
export const removeDonor = respond((req) => blood.removeDonor(req.params.id));
export const issues = respond(() => blood.issues());
export const createIssue = created((req) => blood.createIssue(req.body));
export const updateIssue = respond((req) => blood.updateIssue(req.params.id, req.body));
export const removeIssue = respond((req) => blood.removeIssue(req.params.id));
export const fulfillIssue = respond((req) => blood.fulfillIssue(req.params.id));
