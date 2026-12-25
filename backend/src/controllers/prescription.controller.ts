import * as prescriptions from '../services/prescription.service';
import * as templates from '../services/prescriptionTemplate.service';
import { created, respond } from '../utils/http';

export const list = respond((req) => prescriptions.list(req.query, req.user));
export const get = respond((req) => prescriptions.get(req.params.id, req.user));
export const create = created((req) => prescriptions.create(req.body, req.user));
export const update = respond((req) => prescriptions.update(req.params.id, req.body, req.user));
export const remove = respond((req) => prescriptions.remove(req.params.id, req.user));

export const listTemplates = respond((req) => templates.list(req.query));
export const getTemplate = respond((req) => templates.get(req.params.id));
export const createTemplate = created((req) => templates.create(req.body, req.user!.id));
export const updateTemplate = respond((req) => templates.update(req.params.id, req.body));
export const useTemplate = respond((req) => templates.use(req.params.id));
export const removeTemplate = respond((req) => templates.remove(req.params.id));
