import * as patients from '../services/patient.service';
import { created, respond } from '../utils/http';

export const list = respond((req) => patients.list(req.query, req.user));
export const search = respond((req) => patients.search(req.query, req.user));
export const demographicsStats = respond(() => patients.demographicsStats());
export const registrationMeta = respond(() => patients.registrationMeta());
export const searchMeta = respond(() => patients.searchMeta());
export const dashboard = respond((req) => patients.dashboard(req.query, req.user));
export const get = respond((req) => patients.get(req.params.id, req.user));
export const create = created((req) => patients.create(req.body));
export const update = respond((req) => patients.update(req.params.id, req.body));
export const remove = respond((req) => patients.remove(req.params.id));
