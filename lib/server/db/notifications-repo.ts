import type { Db } from "./client";

type Row = Record<string, unknown>;

export interface NotificationRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  bookingId: string | null;
  readAt: string | null;
  createdAt: string;
}

function rowToNotification(row: Row): NotificationRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: String(row.type),
    title: String(row.title),
    body: String(row.body),
    bookingId:
      row.booking_id === null || row.booking_id === undefined
        ? null
        : String(row.booking_id),
    readAt:
      row.read_at === null || row.read_at === undefined
        ? null
        : String(row.read_at),
    createdAt: String(row.created_at),
  };
}

export async function listNotificationsForUser(
  db: Db,
  userId: string,
  limit = 6,
): Promise<NotificationRecord[]> {
  const rows = await db.query<Row>(
    `SELECT * FROM notifications
      WHERE user_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2`,
    [userId, limit],
  );
  return rows.map(rowToNotification);
}

export async function countUnreadNotifications(
  db: Db,
  userId: string,
): Promise<number> {
  const rows = await db.query<{ c: string | number }>(
    `SELECT COUNT(*) AS c FROM notifications
      WHERE user_id = $1 AND read_at IS NULL`,
    [userId],
  );
  return rows[0] ? Number(rows[0].c) : 0;
}

export async function markAllNotificationsRead(
  db: Db,
  userId: string,
  readAt: string,
): Promise<void> {
  await db.query(
    `UPDATE notifications SET read_at = $1
      WHERE user_id = $2 AND read_at IS NULL`,
    [readAt, userId],
  );
}
