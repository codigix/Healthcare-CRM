import { badRequest } from './http';

/** Parses a date sent by the browser; empty becomes null, nonsense becomes a 400. */
export function toDate(value: unknown, field = 'date'): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value as string);
  if (Number.isNaN(date.getTime())) throw badRequest(`Invalid date for ${field}`);
  return date;
}

export function startOfDay(offsetDays = 0): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

export function ageOn(dob: Date, today = new Date()): number {
  const beforeBirthday = today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate());
  return today.getFullYear() - dob.getFullYear() - (beforeBirthday ? 1 : 0);
}

export const shortDate = (date: Date) =>
  new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
