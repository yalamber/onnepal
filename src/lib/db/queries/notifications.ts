import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { notifications, notificationPreferences, users } from '../schema';
import type { Database } from '../index';
import { generateId } from '@/lib/utils';

// Rows of older types (reviews, bookings, comments, messages, reports) still
// exist in the database. They point at retired pages, so the read queries
// below only return the types listed here.
export type NotificationType =
  | 'voice_approved'
  | 'voice_rejected'
  | 'voice_pending' // admin-only
  | 'trek_approved'
  | 'trek_rejected'
  | 'trek_pending' // admin-only
  | 'city_post_approved'
  | 'city_post_rejected'
  | 'city_post_pending' // admin-only
  | 'photo_approved'
  | 'photo_rejected'
  | 'photo_pending' // admin-only
  | 'news_approved'
  | 'news_rejected'
  | 'news_pending' // admin-only
  | 'change_approved'
  | 'change_rejected'
  | 'change_pending'; // admin-only

export const ALL_NOTIFICATION_TYPES: NotificationType[] = [
  'voice_approved',
  'voice_rejected',
  'voice_pending',
  'trek_approved',
  'trek_rejected',
  'trek_pending',
  'city_post_approved',
  'city_post_rejected',
  'city_post_pending',
  'photo_approved',
  'photo_rejected',
  'photo_pending',
  'news_approved',
  'news_rejected',
  'news_pending',
  'change_approved',
  'change_rejected',
  'change_pending',
];

// Human-readable labels used in the prefs UI and the popover empty-state
// fallback when a notification has a type we somehow forgot to label.
export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  voice_approved: 'When my voice is published',
  voice_rejected: 'When my voice is rejected',
  voice_pending: 'New voices to moderate',
  trek_approved: 'When a trek I shared is published',
  trek_rejected: 'When a trek I shared is not published',
  trek_pending: 'New shared treks to review',
  city_post_approved: 'When something I posted on a city page is published',
  city_post_rejected: 'When something I posted on a city page is not published',
  city_post_pending: 'New city page posts to review',
  photo_approved: 'When a photo I shared is published',
  photo_rejected: 'When a photo I shared is not published',
  photo_pending: 'New member photos to review',
  news_approved: 'When a news link I sent about a candidate is published',
  news_rejected: 'When a news link I sent about a candidate is not published',
  news_pending: 'New candidate news links to review',
  change_approved: 'When a change I suggested to who holds an office is recorded',
  change_rejected: 'When a change I suggested to who holds an office is not recorded',
  change_pending: 'New changes to office holders to review',
};

// Admin-only types — these are inserted into rows for users where is_admin = 1
// and should be hidden in the prefs UI for non-admins.
export const ADMIN_ONLY_TYPES: NotificationType[] = ['voice_pending', 'trek_pending', 'city_post_pending', 'photo_pending', 'news_pending', 'change_pending'];

export interface NotificationRow {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string | null;
  linkHref: string | null;
  isRead: boolean;
  createdAt: number;
}

function toMs(v: Date | number | null | undefined): number {
  if (v == null) return 0;
  return v instanceof Date ? v.getTime() : Number(v);
}

function rowToNotification(r: typeof notifications.$inferSelect): NotificationRow {
  return {
    id: r.id,
    userId: r.userId,
    type: r.type as NotificationType,
    title: r.title,
    body: r.body,
    linkHref: r.linkHref,
    isRead: r.isRead,
    createdAt: toMs(r.createdAt),
  };
}

interface CreateInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  linkHref?: string | null;
}

/**
 * Insert a notification, gated by the user's preference for this type.
 * If the user has explicitly opted out (in_app = false) we skip silently.
 *
 * Best-effort: any errors (DB unavailable, table missing pre-migration) are
 * swallowed so the calling event handler isn't blocked from completing.
 */
export async function createNotification(db: Database, input: CreateInput): Promise<void> {
  try {
    // Check opt-out. No row → default ON.
    const pref = await db
      .select({ inApp: notificationPreferences.inApp })
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, input.userId),
          eq(notificationPreferences.type, input.type),
        ),
      )
      .limit(1);
    if (pref[0] && pref[0].inApp === false) return; // opted out

    await db.insert(notifications).values({
      id: generateId(),
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      linkHref: input.linkHref ?? null,
      isRead: false,
      createdAt: new Date(),
    });
  } catch (err) {
    // Non-fatal — log and move on. The calling flow shouldn't 500 because the
    // notification couldn't be persisted.
    console.error('[notifications] createNotification failed', {
      userId: input.userId,
      type: input.type,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Fan-out helper for admin-only notification types — inserts one notification
 * per is_admin user. Use for voice_pending, report_received.
 */
export async function notifyAllAdmins(db: Database, input: Omit<CreateInput, 'userId'>): Promise<void> {
  try {
    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isAdmin, true));
    await Promise.all(admins.map((a) => createNotification(db, { ...input, userId: a.id })));
  } catch (err) {
    console.error('[notifications] notifyAllAdmins failed', err);
  }
}

export async function getUnreadCount(db: Database, userId: string): Promise<number> {
  const rows = await db
    .select({ c: sql<number>`count(*)` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false), inArray(notifications.type, ALL_NOTIFICATION_TYPES)));
  return Number(rows[0]?.c ?? 0);
}

export async function getNotifications(
  db: Database,
  userId: string,
  opts: { unreadOnly?: boolean; page?: number; limit?: number } = {},
): Promise<NotificationRow[]> {
  const { unreadOnly = false, page = 1, limit = 20 } = opts;
  const offset = (page - 1) * limit;
  const conditions = [eq(notifications.userId, userId), inArray(notifications.type, ALL_NOTIFICATION_TYPES)];
  if (unreadOnly) conditions.push(eq(notifications.isRead, false));

  const rows = await db
    .select()
    .from(notifications)
    .where(and(...conditions))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .offset(offset);
  return rows.map(rowToNotification);
}

export async function getNotificationsCount(db: Database, userId: string, opts: { unreadOnly?: boolean } = {}): Promise<number> {
  const conditions = [eq(notifications.userId, userId), inArray(notifications.type, ALL_NOTIFICATION_TYPES)];
  if (opts.unreadOnly) conditions.push(eq(notifications.isRead, false));
  const rows = await db
    .select({ c: sql<number>`count(*)` })
    .from(notifications)
    .where(and(...conditions));
  return Number(rows[0]?.c ?? 0);
}

export async function markAsRead(db: Database, userId: string, id: string): Promise<void> {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
}

export async function markAllAsRead(db: Database, userId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
}

// ---- Preferences -----------------------------------------------------------

export type PreferenceRecord = Record<NotificationType, boolean>;

export async function getPreferences(db: Database, userId: string): Promise<PreferenceRecord> {
  const rows = await db
    .select({ type: notificationPreferences.type, inApp: notificationPreferences.inApp })
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  const map: PreferenceRecord = Object.fromEntries(
    ALL_NOTIFICATION_TYPES.map((t) => [t, true]),
  ) as PreferenceRecord;
  for (const r of rows) {
    if ((ALL_NOTIFICATION_TYPES as string[]).includes(r.type)) {
      map[r.type as NotificationType] = r.inApp;
    }
  }
  return map;
}

export async function setPreference(db: Database, userId: string, type: NotificationType, inApp: boolean): Promise<void> {
  // Upsert. SQLite doesn't have ON CONFLICT-friendly drizzle helpers across
  // versions, so do a SELECT-then-UPDATE-or-INSERT.
  const existing = await db
    .select({ id: notificationPreferences.id })
    .from(notificationPreferences)
    .where(and(
      eq(notificationPreferences.userId, userId),
      eq(notificationPreferences.type, type),
    ))
    .limit(1);
  const now = new Date();
  if (existing[0]) {
    await db
      .update(notificationPreferences)
      .set({ inApp, updatedAt: now })
      .where(eq(notificationPreferences.id, existing[0].id));
  } else {
    await db.insert(notificationPreferences).values({
      id: generateId(),
      userId,
      type,
      inApp,
      createdAt: now,
      updatedAt: now,
    });
  }
}
