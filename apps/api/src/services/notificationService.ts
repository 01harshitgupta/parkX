import type { NotificationDTO, NotificationType } from '@parkx/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { emitUserNotification } from '../sockets/index.js';

export function toNotificationDTO(n: {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  metadata: unknown;
  createdAt: Date;
}): NotificationDTO {
  return {
    id: n.id,
    type: n.type as NotificationType,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    metadata: (n.metadata as Record<string, unknown> | null) ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
}): Promise<NotificationDTO> {
  const created = await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      metadata: input.metadata,
    },
  });
  const dto = toNotificationDTO(created);
  emitUserNotification(input.userId, dto);
  return dto;
}

export async function listUserNotifications(userId: string, limit = 30): Promise<{
  items: NotificationDTO[];
  unreadCount: number;
}> {
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return { items: rows.map(toNotificationDTO), unreadCount };
}

export async function markNotificationRead(userId: string, id: string): Promise<void> {
  await prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
}
