import { badRequest } from './http';
import { toDate } from './dates';

/** How a request value is stored. `keepOnEmpty`: an empty value in an update leaves the column as it is. */
export interface Field {
  type?: 'text' | 'number' | 'date' | 'flag';
  default?: unknown;
  keepOnEmpty?: boolean;
  /** A cleared text is stored as NULL instead of '' (links to other tables). */
  emptyAsNull?: boolean;
  /** Set on creation only. */
  createOnly?: boolean;
}
export type Fields = Record<string, Field>;
type Body = Record<string, unknown>;

const isEmpty = (v: unknown) => v === undefined || v === null || v === '';

function convert(name: string, { type }: Field, value: unknown): unknown {
  if (type === 'flag') return Boolean(value);
  if (isEmpty(value)) return null;
  if (type === 'number') {
    const n = Number(value);
    if (!Number.isFinite(n)) throw badRequest(`${name} must be a number`);
    return n;
  }
  if (type === 'date') return toDate(value, name);
  if (typeof value === 'object') throw badRequest(`${name} must be text`);
  return value;
}

export function requireFields(body: Body, names: string[], message = `Missing required fields: ${names.join(', ')}`) {
  if (names.some((name) => isEmpty(body[name]))) throw badRequest(message);
}

/** Column values for a new row: only known fields, with their defaults. */
export function forCreate(fields: Fields, body: Body): Body {
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => {
    const value = isEmpty(body[name]) ? field.default : body[name];
    return [name, convert(name, field, typeof value === 'function' ? value() : value)];
  }));
}

/** Column values for an update: only the known fields the caller sent. */
export function forUpdate(fields: Fields, body: Body): Body {
  const changes: Body = {};
  for (const [name, field] of Object.entries(fields)) {
    if (body[name] === undefined || field.createOnly) continue;
    if (field.keepOnEmpty && isEmpty(body[name])) continue;
    const value = convert(name, field, body[name]);
    if (value === null && field.type === 'number') changes[name] = 0;
    else changes[name] = body[name] === '' && !field.type && !field.emptyAsNull ? '' : value;
  }
  return changes;
}
