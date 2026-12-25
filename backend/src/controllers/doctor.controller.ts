import * as doctors from '../services/doctor.service';
import { created, respond } from '../utils/http';

export const list = respond((req) => doctors.list(req.query));
export const search = respond((req) => doctors.search(req.query));
export const available = respond((req) => doctors.available(req.query));
export const get = respond((req) => doctors.get(req.params.id));
export const create = created((req) => doctors.create(req.body));
export const update = respond((req) => doctors.update(req.params.id, req.body));
export const remove = respond((req) => doctors.remove(req.params.id));
