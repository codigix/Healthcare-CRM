import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  department?: string | null;
  doctorId?: string | null;
}

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

/** An error with a message that is safe to show to the user. `extra` is added to the JSON answer. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}
export const badRequest = (message: string) => new HttpError(400, message);
export const forbidden = (message: string) => new HttpError(403, message);
export const notFound = (message: string) => new HttpError(404, message);

/** Turns a function that returns data into a route handler; errors go to the central error handler. */
export const respond = (work: (req: Request) => unknown, status = 200): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(status).json(await work(req));
    } catch (error) {
      next(error);
    }
  };
export const created = (work: (req: Request) => unknown) => respond(work, 201);

export type Query = Record<string, unknown>;

/** A query-string value as trimmed text; '' when missing. */
export const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const like = (value: unknown) => `%${text(value)}%`;

const MAX_LIMIT = 1000;
export function paging(query: Query, defaultLimit = 10) {
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(Number(query.limit)) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}
