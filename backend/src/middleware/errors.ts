import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http';

const columnIn = (message: string) => message.match(/(?:column|Column|Field) '([^']+)'/)?.[1] ?? 'value';

/** Database errors the user can do something about. Anything else stays a 500 without internal details. */
function fromDatabase(error: any): HttpError | undefined {
  const message = String(error?.sqlMessage ?? '');
  switch (error?.code) {
    case 'ER_DUP_ENTRY': return new HttpError(400, 'A record with the same unique value already exists');
    case 'ER_BAD_NULL_ERROR':
    case 'ER_NO_DEFAULT_FOR_FIELD': return new HttpError(400, `${columnIn(message)} is required`);
    case 'ER_DATA_TOO_LONG': return new HttpError(400, `The text for "${columnIn(message)}" is too long to be saved`);
    case 'ER_TRUNCATED_WRONG_VALUE':
    case 'ER_WARN_DATA_OUT_OF_RANGE':
    case 'WARN_DATA_TRUNCATED': return new HttpError(400, `Invalid value for ${columnIn(message)}`);
    case 'ER_NO_REFERENCED_ROW_2': return new HttpError(400, 'The selected linked record does not exist');
    case 'ER_ROW_IS_REFERENCED_2': return new HttpError(409, 'This record is still in use and cannot be deleted');
    case 'ER_NO_SUCH_TABLE': return new HttpError(503, 'This feature is not available: its database table does not exist');
    case 'ECONNREFUSED':
    case 'ECONNRESET':
    case 'ETIMEDOUT':
    case 'EHOSTUNREACH':
    case 'ENOTFOUND':
    case 'PROTOCOL_CONNECTION_LOST':
    case 'ER_ACCESS_DENIED_ERROR': return new HttpError(503, 'The hospital database cannot be reached. Check the connection to the database server, then try again.');
    default: return undefined;
  }
}

export function apiNotFound(req: Request, res: Response) {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(error: any, req: Request, res: Response, _next: NextFunction) {
  const known = error instanceof HttpError ? error : fromDatabase(error);
  const status: number = known?.status ?? (Number(error?.status) || 500);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, error);
  if (res.headersSent) return void res.destroy();

  let message = known?.message;
  if (!message) {
    if (error?.type === 'entity.parse.failed') message = 'Invalid JSON in request body';
    else if (status === 413) message = 'Request body too large';
    else message = status >= 500 ? 'Internal server error' : 'Request failed';
  }
  res.status(status).json({ error: message, ...known?.extra });
}
