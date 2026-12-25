import * as appointments from '../services/appointment.service';
import { created, respond } from '../utils/http';

export const list = respond((req) => appointments.list(req.query, req.user));
export const get = respond((req) => appointments.get(req.params.id, req.user));
export const create = created((req) => appointments.create(req.body));
export const createWithNames = created((req) => appointments.createWithNames(req.body));
export const update = respond((req) => appointments.update(req.params.id, req.body, req.user));
export const remove = respond((req) => appointments.remove(req.params.id, req.user));
export const complete = respond((req) => appointments.complete(req.params.id, req.body, req.user));
export const sendLabRequest = respond((req) => appointments.sendLabRequest(req.params.id, req.user));
export const sendAdmissionRequest = respond((req) => appointments.sendAdmissionRequest(req.params.id, req.user));
