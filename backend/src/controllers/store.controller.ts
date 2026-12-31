import type { Request, RequestHandler } from 'express';
import { isAdmin } from '../middleware/auth';
import * as access from '../services/storeAccess';
import * as store from '../services/store.service';
import { findFile } from '../services/storeFiles';
import { forbidden, HttpError, notFound, respond } from '../utils/http';

/** A browser must never see an old copy of these. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export const requireActiveStaff: RequestHandler = async (req, _res, next) => {
  try {
    // Only doctors and nurses have such a login; for all others the data is not needed.
    if (access.isStaffLogin(req.user!)) access.requireActiveStaff(req.user!, (await store.read('hospital-admin')).data);
    next();
  } catch (error) {
    next(error);
  }
};

/** A doctor's patients are known from the hospital data, also for the bills in other modules. */
const hospitalFor = async (req: Request, module: string) => (access.isOneDoctor(req.user!) && module !== 'hospital-admin' ? (await store.read('hospital-admin')).data : null);

export const versions = respond(async (req) => Object.fromEntries(Object.entries(await store.versions()).filter(([module]) => access.levelOf(req.user!, module))));
export const read = respond(async (req) => {
  const { module } = req.params;
  access.requireLevel(req.user!, module, 'read');
  return access.present(req.user!, module, await store.read(module), await hospitalFor(req, module));
});

/** One PDF or image of the hospital data, for a user who may see a record that has it. */
export const file = respond(async (req) => {
  access.requireLevel(req.user!, 'hospital-admin', 'read');
  const data = (await store.read('hospital-admin')).data ?? {};
  const found = findFile(access.visible(req.user!, 'hospital-admin', data), req.params.hash);
  if (found) return { file: found };
  throw findFile(data, req.params.hash) ? forbidden('Access denied: this file is not of your patient or department') : notFound('This file no longer exists');
});

/** On a conflict the browser needs the current document, together with status 409. */
const orConflict = (work: (req: Request) => ReturnType<typeof store.patch>): RequestHandler => async (req, res, next) => {
  const { module } = req.params;
  try {
    access.requireLevel(req.user!, module, 'write');
    const result = await work(req);
    const hospital = await hospitalFor(req, module);
    if ('conflict' in result) res.status(409).json(access.present(req.user!, module, result.conflict, hospital));
    else res.json(result.data ? { ...result, data: access.forBrowser(req.user!, module, result.data, hospital) } : result);
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(`Could not save "${req.params.module}"`);
    next(error);
  }
};
export const initialise = orConflict((req) => {
  if (!isAdmin(req.user!)) throw forbidden('Only an administrator can start this data');
  return store.initialise(req.params.module, req.body?.data);
});
export const patch = orConflict((req) => store.patch(req.params.module, req.body, (ops, now) => access.allowedOps(req.user!, req.params.module, ops, now)));
