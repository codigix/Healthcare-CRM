import mysql, { Pool, PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { HttpError } from '../utils/http';
import { config } from './env';

export type Db = Pool | PoolConnection;

const options = {
  ...config.db,
  // MySQL asks for its login key again after a restart. Safe only on this machine or through the SSH tunnel.
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(config.db.host ?? ''),
  // Date-times are stored in UTC, also when the API runs on a PC in another time zone.
  timezone: 'Z',
  // Idle sockets are dropped by firewalls without notice, which breaks the next query.
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  idleTimeout: 60_000,
};
export const pool = mysql.createPool(options);
/** Only for snapshot(): several statements in one request are a risk wherever text from users is part of the SQL. */
const snapshots = mysql.createPool({ ...options, connectionLimit: 5, multipleStatements: true });

// The live MySQL server runs on Indian time; without this, times MySQL fills in itself would be 5h30m off.
for (const each of [pool, snapshots]) each.on('connection', (connection) => { connection.query("SET time_zone = '+00:00'"); });

export const closePools = () => Promise.all([pool.end(), snapshots.end()]);

export async function rows<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  const [result] = await db.query(sql, params);
  return result as T[];
}

/**
 * Runs fixed SELECTs in one request, all seeing the database at the same moment. Over the tunnel to the live server every
 * request takes about 0.1 s, so asking for a hundred tables one by one takes ten. Dates come as text.
 */
export async function snapshot(selects: string[]): Promise<any[][]> {
  const sql = ['START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY', ...selects, 'COMMIT'].join(';\n');
  const db = await snapshots.getConnection();
  try {
    const [results] = await db.query<any>({ sql, dateStrings: true } as any);
    db.release();
    return results.slice(1, -1);
  } catch (error) {
    db.destroy(); // its transaction may still be open
    throw error;
  }
}

export async function one<T = any>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T | undefined> {
  return (await rows<T>(sql, params, db))[0];
}

/** Runs INSERT / UPDATE / DELETE and returns the number of matched rows. */
export async function run(sql: string, params: unknown[] = [], db: Db = pool): Promise<number> {
  const [result] = await db.query(sql, params);
  return (result as ResultSetHeader).affectedRows;
}

export async function insert(table: string, data: Record<string, unknown>, db: Db = pool) {
  await db.query('INSERT INTO ?? SET ?', [table, data]);
}

/** Everything in `work` is saved together, or not at all. */
export async function transaction<T>(work: (db: PoolConnection) => Promise<T>): Promise<T> {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await work(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback().catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}

let checked = false;
/** Fails when the database cannot be reached, or is not the server this setup is meant for. */
export async function checkServer(): Promise<void> {
  if (checked) return;
  const { server } = (await one('SELECT @@hostname server'))!;
  if (config.expectedServer && server !== config.expectedServer) {
    throw new HttpError(503, `Wrong database server: connected to "${server}", expected "${config.expectedServer}". Nothing was read or saved.`);
  }
  checked = true;
}

export async function databaseIsUp(): Promise<boolean> {
  return checkServer().then(() => pool.query('SELECT 1')).then(() => true, () => false);
}
