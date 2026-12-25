import { created, respond } from '../utils/http';
import type { Crud } from '../services/crud.service';

export const createCrudController = (service: Crud) => ({
  list: respond((req) => service.list(req.query)),
  get: respond((req) => service.get(req.params.id)),
  create: created((req) => service.create(req.body)),
  update: respond((req) => service.update(req.params.id, req.body)),
  setStatus: respond((req) => service.setStatus(req.params.id, req.body)),
  remove: respond((req) => service.remove(req.params.id)),
});
