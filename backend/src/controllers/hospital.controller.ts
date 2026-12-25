import * as departments from '../services/department.service';
import * as hospital from '../services/hospital.service';
import * as transfers from '../services/transfer.service';
import { created, respond } from '../utils/http';

export const summary = respond(() => hospital.summary());
export const profile = respond(() => hospital.profile());
export const saveProfile = respond((req) => hospital.saveProfile(req.body));
export const list = respond((req) => hospital.list(req.params.entity, req.query));
export const create = created((req) => hospital.create(req.params.entity, req.body));
export const update = respond((req) => hospital.update(req.params.entity, req.params.id, req.body));
export const remove = respond((req) => hospital.remove(req.params.entity, req.params.id));

export const listDepartments = respond((req) => departments.list(req.query));
export const departmentDoctors = respond((req) => departments.doctorsList(req.query));
export const departmentStatistics = respond(() => departments.statistics());
export const getDepartment = respond((req) => departments.get(req.params.id));
export const createDepartment = created((req) => departments.create(req.body));
export const updateDepartment = respond((req) => departments.update(req.params.id, req.body));
export const removeDepartment = respond((req) => departments.remove(req.params.id));

export const listTransfers = respond((req) => transfers.list(req.query));
export const getTransfer = respond((req) => transfers.get(req.params.id));
export const createTransfer = created((req) => transfers.create(req.body));
export const updateTransfer = respond((req) => transfers.update(req.params.id, req.body));
export const removeTransfer = respond((req) => transfers.remove(req.params.id));
