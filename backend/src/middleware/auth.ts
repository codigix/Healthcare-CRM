import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { forbidden, HttpError, type AuthUser } from '../utils/http';

const ADMIN_NAMES = ['superadmin', 'super admin', 'admin', 'administration', 'administrator'];

/** True when a role or department name gives administrator rights. */
export const isAdminName = (name: unknown) => typeof name === 'string' && ADMIN_NAMES.includes(name.trim().toLowerCase());
export const isAdmin = (user?: Partial<AuthUser>) => isAdminName(user?.role) || isAdminName(user?.department);
export const isDoctor = (user?: AuthUser) => user?.role === 'doctor' || Boolean(user?.doctorId);

export function verifyToken(header?: string): AuthUser | undefined {
  const token = header?.split(' ')[1];
  if (!token) return undefined;
  try {
    return jwt.verify(token, config.jwtSecret) as AuthUser;
  } catch {
    return undefined;
  }
}

/** Every route behind this needs a valid login token. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  req.user = verifyToken(req.headers.authorization);
  if (req.user) return next();
  next(new HttpError(401, req.headers.authorization?.split(' ')[1] ? 'Invalid token' : 'No token provided'));
}

export const requireAdmin = (message: string) => (req: Request, _res: Response, next: NextFunction) =>
  next(isAdmin(req.user) ? undefined : forbidden(message));

export const denyDoctors = (message: string) => (req: Request, _res: Response, next: NextFunction) =>
  next(isDoctor(req.user) ? forbidden(message) : undefined);
