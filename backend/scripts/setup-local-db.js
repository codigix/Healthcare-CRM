/**
 * npm run db:setup:local - prepares the MySQL server on this PC, using backend/.env.local:
 * creates the database, the missing tables, and the 16 department logins (password: password123).
 * Safe to repeat: nothing is dropped, and existing logins keep their password.
 */
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env.local'), override: true });
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const LOGINS = [
  ['Super Admin User', 'superadmin@medixpro.com', 'superadmin', 'Super Admin'],
  ['Admin User', 'admin@medixpro.com', 'admin', 'Administration'],
  ['receptionist', 'receptionist@medixpro.com', 'receptionist', 'Reception & Front Office'],
  ['Doctor User', 'doctor@medixpro.com', 'doctor', 'Clinical Services'],
  ['Nurse User', 'nurse@medixpro.com', 'nurse', 'Nursing & Patient Care'],
  ['Diagnostics User', 'laboratory@medixpro.com', 'laboratory', 'Diagnostics'],
  ['OT', 'OT@medixpro.com', 'ot', 'OT & Critical Care'],
  ['pharmacy', 'pharmacy@medixpro.com', 'pharmacy', 'Pharmacy'],
  ['inventory', 'inventory@medixpro.com', 'inventory', 'Inventory & Procurement'],
  ['finance', 'finance@medixpro.com', 'finance', 'Finance & Accounts'],
  ['HR', 'HR@medixpro.com', 'hr', 'Human Resources'],
  ['Medical Records User', 'records@medixpro.com', 'records', 'Medical Records & Quality'],
  ['CRM User', 'crm@medixpro.com', 'crm', 'Patient Relationship (CRM)'],
  ['facilities', 'facilities@medixpro.com', 'facilities', 'Facilities & Support'],
  ['IT', 'IT@medixpro.com', 'it', 'IT & System'],
  ['Executive MIS User', 'executive@medixpro.com', 'executive', 'Executive MIS'],
];

(async () => {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_NAME) throw new Error('backend/.env.local is missing DB_HOST, DB_USER or DB_NAME');
  // A tunnel to the live server also looks like "localhost", so only the standard local port is accepted.
  if (!['localhost', '127.0.0.1', '::1'].includes(DB_HOST) || Number(DB_PORT || 3306) !== 3306) {
    throw new Error(`Refusing to run against ${DB_HOST}:${DB_PORT}. Local setup only works on this PC, port 3306.`);
  }
  const db = await mysql.createConnection({ host: DB_HOST, port: 3306, user: DB_USER, password: DB_PASSWORD, multipleStatements: true, timezone: 'Z' });
  await db.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [DB_NAME]);
  await db.changeUser({ database: DB_NAME });
  await db.query(fs.readFileSync(path.join(root, 'database', 'schema.sql'), 'utf8'));
  // The tables of the browser modules point to each other in circles, so the check is off while they are created.
  await db.query(`SET foreign_key_checks = 0; ${fs.readFileSync(path.join(root, 'scripts', 'json-to-mysql', 'schema.sql'), 'utf8')}\nSET foreign_key_checks = 1;`);

  const password = await bcrypt.hash('password123', 10);
  const now = new Date();
  for (const [name, email, role, department] of LOGINS) {
    await db.query('INSERT IGNORE INTO users SET ?', { id: randomUUID(), name, email, password, role, department, createdAt: now, updatedAt: now });
  }
  const [[tables]] = await db.query('SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  const [[users]] = await db.query('SELECT COUNT(*) n FROM users');
  await db.end();
  console.log(`Database "${DB_NAME}" is ready: ${tables.n} tables, ${users.n} logins. Start the app with "npm run dev" in the project root.`);
})().catch((error) => {
  console.error('SETUP FAILED:', error.message);
  process.exit(1);
});
