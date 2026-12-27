import crypto from 'node:crypto';
import type {
  DeviceRegistrationRecord,
  NotificationCategory,
  NotificationPreferencesRecord,
  NotificationRecord,
} from '@ipovista/shared-types';

const notificationsStore = new Map<string, NotificationRecord[]>();
const prefsStore = new Map<string, NotificationPreferencesRecord>();
const devicesStore = new Map<string, DeviceRegistrationRecord[]>();

export function getUserPreferences(userId: string): NotificationPreferencesRecord {
  const existing = prefsStore.get(userId);
  if (existing) return existing;
  const defaults: NotificationPreferencesRecord = {
    userId,
    globalMute: false,
    ipoOpeningAlerts: true,
    ipoClosingReminders: true,
    allotmentReminders: true,
    listingReminders: true,
    subscriptionUpdates: true,
    gmpUpdates: false,
    watchlistNotifications: true,
    emailEnabled: false,
    pushEnabled: false,
    updatedAt: new Date().toISOString(),
  };
  prefsStore.set(userId, defaults);
  return defaults;
}

export function updateUserPreferences(
  userId: string,
  patch: Partial<Omit<NotificationPreferencesRecord, 'userId' | 'updatedAt'>>
): NotificationPreferencesRecord {
  const current = getUserPreferences(userId);
  const next: NotificationPreferencesRecord = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  prefsStore.set(userId, next);
  return next;
}

function isCategoryAllowed(prefs: NotificationPreferencesRecord, cat: NotificationCategory): boolean {
  if (prefs.globalMute) return false;
  switch (cat) {
    case 'IPO_OPENING_SOON': return prefs.ipoOpeningAlerts;
    case 'IPO_CLOSING_SOON': return prefs.ipoClosingReminders;
    case 'ALLOTMENT_REMINDER':
    case 'ALLOTMENT_AVAILABLE': return prefs.allotmentReminders;
    case 'LISTING_REMINDER': return prefs.listingReminders;
    case 'SUBSCRIPTION_MILESTONE': return prefs.subscriptionUpdates;
    case 'GMP_UPDATE': return prefs.gmpUpdates;
    case 'WATCHLIST_UPDATE': return prefs.watchlistNotifications;
    default: return true;
  }
}

export function dispatchNotification(params: {
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  ipoSlug?: string | null;
  priority?: 'LOW' | 'NORMAL' | 'HIGH';
  source: string;
  dedupeKey?: string | null;
}): NotificationRecord | null {
  const prefs = getUserPreferences(params.userId);
  if (!isCategoryAllowed(prefs, params.category)) return null;

  const list = notificationsStore.get(params.userId) ?? [];
  if (params.dedupeKey && list.some((n) => n.dedupeKey === params.dedupeKey)) {
    return null; // Prevent duplicate notifications
  }

  const record: NotificationRecord = {
    id: `ntf-${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    category: params.category,
    title: params.title,
    message: params.message,
    ipoSlug: params.ipoSlug ?? null,
    isRead: false,
    priority: params.priority ?? 'NORMAL',
    source: params.source,
    dedupeKey: params.dedupeKey ?? null,
    createdAt: new Date().toISOString(),
  };
  list.unshift(record);
  notificationsStore.set(params.userId, list);
  return record;
}

export function getUserNotifications(userId: string): NotificationRecord[] {
  return notificationsStore.get(userId) ?? [];
}

export function markRead(userId: string, id: string): boolean {
  const list = notificationsStore.get(userId) ?? [];
  const item = list.find((n) => n.id === id);
  if (!item) return false;
  item.isRead = true;
  return true;
}

export function markAllRead(userId: string): number {
  const list = notificationsStore.get(userId) ?? [];
  let updated = 0;
  for (const item of list) {
    if (!item.isRead) {
      item.isRead = true;
      updated += 1;
    }
  }
  return updated;
}

export function registerDevice(
  userId: string,
  platform: 'WEB' | 'ANDROID',
  deviceToken: string
): DeviceRegistrationRecord {
  // Store only SHA-256 hash — never expose raw push token in responses/logs
  const tokenHash = crypto.createHash('sha256').update(deviceToken).digest('hex');
  const list = devicesStore.get(userId) ?? [];
  const existing = list.find((d) => d.tokenHash === tokenHash);
  if (existing) return existing;

  const rec: DeviceRegistrationRecord = {
    id: `dev-${crypto.randomUUID().slice(0, 10)}`,
    userId,
    platform,
    tokenHash,
    provider: platform === 'ANDROID' ? 'FCM_PENDING' : 'WEB_PUSH_PENDING',
    registeredAt: new Date().toISOString(),
  };
  list.push(rec);
  devicesStore.set(userId, list);
  return rec;
}
