import { createHash, randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { insert, one, rows, run, transaction } from '../config/database';
import { isAdmin } from '../middleware/auth';
import { badRequest, forbidden, notFound, type AuthUser } from '../utils/http';

const DEPARTMENT_LOGINS = ['superadmin', 'admin', 'receptionist', 'doctor', 'nurse', 'laboratory', 'ot', 'pharmacy', 'inventory',
  'finance', 'hr', 'records', 'crm', 'facilities', 'it', 'executive'].map((name) => `${name}@medixpro.com`);

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

/** The department decides what a user sees; the stored role is only used when there is none. */
async function toPublicUser(user: any) {
  const doctor = user.role === 'doctor' ? await one('SELECT id FROM doctors WHERE email = ?', [user.email]) : undefined;
  return {
    id: user.id, name: user.name, email: user.email,
    role: user.department ? user.department.toLowerCase() : user.role,
    department: user.department, doctorId: doctor?.id ?? null,
  };
}

async function toSession(user: any) {
  const publicUser = await toPublicUser(user);
  const { name: _name, ...claims } = publicUser;
  return { token: jwt.sign(claims, config.jwtSecret, { expiresIn: '7d' }), user: publicUser };
}

export const departmentLogins = () => rows('SELECT id, email, role, department FROM users WHERE email IN (?)', [DEPARTMENT_LOGINS]);

export async function register(body: any = {}, caller?: AuthUser) {
  if (!isAdmin(caller)) throw forbidden('New accounts can only be created by an administrator. Please ask your administrator.');
  const { name, email, password, department } = body;
  if (!name || !email || !password) throw badRequest('Name, email and password are required');
  if ([name, email, password].some((v) => typeof v !== 'string')) throw badRequest('Name, email and password must be text');
  const role = body.role || 'doctor';
  if (await one('SELECT id FROM users WHERE email = ?', [email])) throw badRequest('Email already exists');

  const now = new Date();
  const user = { id: randomUUID(), name, email, password: await hashPassword(password), role, department: department || null, createdAt: now, updatedAt: now };
  await transaction(async (db) => {
    await insert('users', user, db);
    if (role === 'doctor' && !(await one('SELECT id FROM doctors WHERE email = ?', [email], db))) {
      await insert('doctors', {
        id: randomUUID(), name, email, phone: body.phone || '', specialization: body.specialization || 'General Medicine',
        experience: Number(body.experience) || 0, schedule: 'Monday-Friday, 9:00 AM - 5:00 PM', avatar: body.avatar || null,
        createdAt: now, updatedAt: now,
      }, db);
    }
  });
  return toSession(user);
}

/** Marks the user id of a doctor or nurse whose login was made in Hospital Administration. */
export const STAFF_PREFIX = 'local-staff:';
const STAFF = 'SELECT s.id, s.name, s.staffType, s.status, l.* FROM staff_logins l JOIN hms_staff s ON s.id = l.staffId WHERE l.passwordHash IS NOT NULL AND ';
const toStaffUser = (s: any) => ({
  id: `${STAFF_PREFIX}${s.id}`, name: s.name, email: s.loginEmail, role: s.staffType === 'Nurse' ? 'nurse' : 'doctor',
  department: s.staffType === 'Nurse' ? 'Nursing & Patient Care' : 'Clinical Services', doctorId: s.staffType === 'Doctor' ? s.id : null,
});

function staffLogin(staff: any, password: string) {
  // The Staff page makes this hash in the browser (frontend/src/data/localAuth.ts).
  if (createHash('sha256').update(`${staff.passwordSalt}:${password}`).digest('hex') !== staff.passwordHash) throw badRequest('Invalid credentials');
  if (staff.loginEnabled !== 'Yes') throw badRequest('This login has been switched off. Ask the administrator.');
  if (staff.status === 'Inactive') throw badRequest('This staff member is marked Inactive. Ask the administrator.');
  const user = toStaffUser(staff);
  const { name: _name, ...claims } = user;
  return { token: jwt.sign(claims, config.jwtSecret, { expiresIn: '7d' }), user };
}

export async function login({ email, password }: any = {}) {
  if (!email || !password) throw badRequest('Email and password required');
  const staff = await one(`${STAFF}l.loginEmail = ?`, [String(email).trim()]);
  if (staff) return staffLogin(staff, String(password));
  const user = await one('SELECT id, name, email, password, role, department FROM users WHERE email = ?', [String(email)]);
  if (!user || !(await bcrypt.compare(String(password), user.password))) throw badRequest('Invalid credentials');
  return toSession(user);
}

export async function profile(userId: string) {
  if (userId.startsWith(STAFF_PREFIX)) {
    const staff = await one(`${STAFF}l.loginEnabled = 'Yes' AND COALESCE(s.status, 'Active') <> 'Inactive' AND s.id = ?`, [userId.slice(STAFF_PREFIX.length)]);
    if (!staff) throw notFound('User not found');
    return toStaffUser(staff);
  }
  const user = await one('SELECT id, name, email, role, department, avatar FROM users WHERE id = ?', [userId]);
  if (!user) throw notFound('User not found');
  return { ...(await toPublicUser(user)), avatar: user.avatar };
}

export async function updateProfile(userId: string, { name, avatar }: any = {}) {
  if (!name) throw badRequest('Name is required');
  await run('UPDATE users SET name = ?, avatar = ?, updatedAt = ? WHERE id = ?', [name, avatar ?? null, new Date(), userId]);
  return profile(userId);
}

export async function changePassword(userId: string, { oldPassword, newPassword }: any = {}) {
  if (!oldPassword || !newPassword) throw badRequest('Old and new password are required');
  const user = await one('SELECT password FROM users WHERE id = ?', [userId]);
  if (!user) throw notFound('User not found');
  if (!(await bcrypt.compare(String(oldPassword), user.password))) throw badRequest('Incorrect old password');
  await run('UPDATE users SET password = ?, updatedAt = ? WHERE id = ?', [await hashPassword(String(newPassword)), new Date(), userId]);
  return { message: 'Password changed successfully' };
}
