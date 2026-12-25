import { like, text } from './http';

/** Collects WHERE conditions with their parameters, so the list and its total always use the same filter. */
export class Where {
  private conditions = ['1=1'];
  readonly params: unknown[] = [];

  add(condition: string, ...params: unknown[]) {
    this.conditions.push(condition);
    this.params.push(...params);
    return this;
  }

  /** column = value, only when a value was given. */
  equals(column: string, value: unknown) {
    return text(value) ? this.add(`${column} = ?`, text(value)) : this;
  }

  /** Any of the columns contains the text, only when a text was given. */
  search(columns: string[], value: unknown) {
    if (!text(value)) return this;
    return this.add(`(${columns.map((c) => `${c} LIKE ?`).join(' OR ')})`, ...columns.map(() => like(value)));
  }

  toString() {
    return `WHERE ${this.conditions.join(' AND ')}`;
  }
}
