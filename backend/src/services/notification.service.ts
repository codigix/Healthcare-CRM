import { randomUUID } from 'crypto';
import { insert, one, rows, run } from '../config/database';
import { badRequest, notFound, type AuthUser } from '../utils/http';

/** Sent to this user, to their department, or to everyone. */
const FOR_USER = '(receiverId = ? OR (department IS NOT NULL AND LOWER(department) = LOWER(?)) OR (receiverId IS NULL AND department IS NULL))';
const audience = (user: AuthUser) => [user.id, user.department || ''];

const get = async (id: string) => {
  const notification = await one('SELECT * FROM notifications WHERE id = ?', [id]);
  if (!notification) throw notFound('Notification not found');
  return notification;
};

export async function list(user: AuthUser) {
  const notifications = await rows(`SELECT * FROM notifications WHERE ${FOR_USER} ORDER BY createdAt DESC`, audience(user));
  return { notifications, unreadCount: notifications.filter((n) => !n.isRead).length };
}

export async function create(body: any = {}, user: AuthUser) {
  if (!body.title || !body.message) throw badRequest('Missing title or message');
  const id = randomUUID();
  const now = new Date();
  await insert('notifications', {
    id, title: body.title, message: body.message, type: body.type || 'info', senderId: user.id, senderName: body.senderName || 'System',
    receiverId: body.receiverId || null, department: body.department || null, isRead: false, createdAt: now, updatedAt: now,
  });
  return get(id);
}

export async function markRead(id: string) {
  await run('UPDATE notifications SET isRead = 1, updatedAt = ? WHERE id = ?', [new Date(), id]);
  return get(id);
}

export async function markAllRead(user: AuthUser) {
  await run(`UPDATE notifications SET isRead = 1, updatedAt = ? WHERE isRead = 0 AND ${FOR_USER}`, [new Date(), ...audience(user)]);
  return { message: 'All notifications marked as read' };
}

export async function remove(id: string) {
  if (!(await run('DELETE FROM notifications WHERE id = ?', [id]))) throw notFound('Notification not found');
  return { message: 'Notification deleted successfully' };
}
