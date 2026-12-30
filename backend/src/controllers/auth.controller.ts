import type { Request } from 'express';
import { config } from '../config/env';
import { verifyToken } from '../middleware/auth';
import * as auth from '../services/auth.service';
import { created, respond } from '../utils/http';

const THIS_PC = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
/** Unless made public, the demo password goes only to a browser on this same PC: not to the network, nor to visitors a web server passes on (they too seem local). */
export const shownPassword = (req: Pick<Request, 'headers' | 'socket'>) => {
  const passedOn = req.headers['x-forwarded-for'] || req.headers['x-real-ip'];
  return config.publicDemoPassword || (!passedOn && THIS_PC.includes(req.socket.remoteAddress ?? '') ? config.demoPassword : undefined);
};
export const departmentLogins = respond(async (req) => {
  const logins = await auth.departmentLogins();
  const password = shownPassword(req);
  return password ? logins.map((login) => ({ ...login, password })) : logins;
});
export const register = created((req) => auth.register(req.body, verifyToken(req.headers.authorization)));
export const login = respond((req) => auth.login(req.body));
export const profile = respond((req) => auth.profile(req.user!.id));
export const updateProfile = respond((req) => auth.updateProfile(req.user!.id, req.body));
export const changePassword = respond((req) => auth.changePassword(req.user!.id, req.body));
