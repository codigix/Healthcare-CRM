import { verifyToken } from '../middleware/auth';
import * as auth from '../services/auth.service';
import { created, respond } from '../utils/http';

export const departmentLogins = respond(() => auth.departmentLogins());
export const register = created((req) => auth.register(req.body, verifyToken(req.headers.authorization)));
export const login = respond((req) => auth.login(req.body));
export const profile = respond((req) => auth.profile(req.user!.id));
export const updateProfile = respond((req) => auth.updateProfile(req.user!.id, req.body));
export const changePassword = respond((req) => auth.changePassword(req.user!.id, req.body));
