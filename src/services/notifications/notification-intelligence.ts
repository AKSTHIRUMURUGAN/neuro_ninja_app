import AsyncStorage from '@react-native-async-storage/async-storage';

export type NotificationCategory =
  | 'Critical'
  | 'Important'
  | 'Financial'
  | 'Health'
  | 'Work/Study'
  | 'Personal'
  | 'Routine'
  | 'Promotional'
  | 'Low priority'
  | 'Unknown';

export interface ClassifiedNotification {
  id: string;
  appName: string;
  packageName: string;
  title: string;
  body: string;
  category: NotificationCategory;
  suppressed: boolean;
  safetyLocked: boolean;
  receivedAt: string;
}

export interface NotificationIntelligenceSettings {
  enabled: boolean;
  suppressPromotional: boolean;
  suppressLowPriority: boolean;
  studyModeActive: boolean;
  whitelistedPackages: string[];
  digestHour: number;
}

const NI_SETTINGS_KEY = 'neuroninja_notification_intel_settings_v1';
const NI_LOG_KEY = 'neuroninja_notification_intel_log_v1';

export const DEFAULT_NI_SETTINGS: NotificationIntelligenceSettings = {
  enabled: true,
  suppressPromotional: true,
  suppressLowPriority: true,
  studyModeActive: false,
  whitelistedPackages: ['com.android.phone', 'com.google.android.dialer'],
  digestHour: 20,
};

const CRITICAL_SAFETY_REGEX =
  /\b(otp|one[\s-]?time|verification\s*code|2fa|two[\s-]?factor|fraud|suspicious|unauthorized|emergency|sos|amber\s*alert|cyclone|earthquake|incoming\s*call|missed\s*call)\b/i;

const FINANCIAL_REGEX = /\b(upi|debited|credited|bank|emi|due|payment|invoice|card|salary|transaction)\b/i;
const HEALTH_REGEX = /\b(medicine|medication|pill|dose|water|hydration|workout|steps|doctor|appointment|lab\s*report)\b/i;
const WORK_STUDY_REGEX = /\b(meeting|deadline|exam|assignment|calendar|standup|class|lecture|jira|slack|teams)\b/i;
const PROMO_REGEX = /\b(sale|discount|offer|% off|cashback|promo|coupon|deal|flash|limited time|subscribe)\b/i;

export function classifyNotificationText(
  appName: string,
  packageName: string,
  title: string,
  body: string
): { category: NotificationCategory; safetyLocked: boolean } {
  const combined = `${appName} ${title} ${body}`;
  if (CRITICAL_SAFETY_REGEX.test(combined)) {
    return { category: 'Critical', safetyLocked: true };
  }
  if (FINANCIAL_REGEX.test(combined)) {
    return { category: 'Financial', safetyLocked: false };
  }
  if (HEALTH_REGEX.test(combined)) {
    return { category: 'Health', safetyLocked: false };
  }
  if (WORK_STUDY_REGEX.test(combined)) {
    return { category: 'Work/Study', safetyLocked: false };
  }
  if (PROMO_REGEX.test(combined)) {
    return { category: 'Promotional', safetyLocked: false };
  }
  if (/whatsapp|telegram|messages|signal/i.test(appName)) {
    return { category: 'Personal', safetyLocked: false };
  }
  if (/instagram|youtube|tiktok|reddit|snapchat/i.test(appName)) {
    return { category: 'Low priority', safetyLocked: false };
  }
  if (/weather|battery|update|backup/i.test(combined)) {
    return { category: 'Routine', safetyLocked: false };
  }
  return { category: 'Unknown', safetyLocked: false };
}

export async function getNotificationIntelSettings(): Promise<NotificationIntelligenceSettings> {
  try {
    const raw = await AsyncStorage.getItem(NI_SETTINGS_KEY);
    if (!raw) return DEFAULT_NI_SETTINGS;
    return { ...DEFAULT_NI_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_NI_SETTINGS;
  }
}

export async function saveNotificationIntelSettings(
  patch: Partial<NotificationIntelligenceSettings>
): Promise<NotificationIntelligenceSettings> {
  const current = await getNotificationIntelSettings();
  const next = { ...current, ...patch };
  await AsyncStorage.setItem(NI_SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function getClassifiedNotifications(): Promise<ClassifiedNotification[]> {
  try {
    const raw = await AsyncStorage.getItem(NI_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function ingestNotificationForIntelligence(input: {
  appName: string;
  packageName: string;
  title: string;
  body: string;
}): Promise<ClassifiedNotification> {
  const settings = await getNotificationIntelSettings();
  const { category, safetyLocked } = classifyNotificationText(
    input.appName,
    input.packageName,
    input.title,
    input.body
  );

  const whitelisted = settings.whitelistedPackages.includes(input.packageName);
  const shouldSuppress =
    !safetyLocked &&
    !whitelisted &&
    settings.enabled &&
    ((category === 'Promotional' && settings.suppressPromotional) ||
      (category === 'Low priority' && (settings.suppressLowPriority || settings.studyModeActive)));

  const item: ClassifiedNotification = {
    id: `ni_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    appName: input.appName,
    packageName: input.packageName,
    title: input.title,
    body: input.body,
    category,
    suppressed: shouldSuppress,
    safetyLocked,
    receivedAt: new Date().toISOString(),
  };

  const existing = await getClassifiedNotifications();
  const updated = [item, ...existing].slice(0, 80);
  await AsyncStorage.setItem(NI_LOG_KEY, JSON.stringify(updated)).catch(() => {});
  return item;
}

export async function restoreSuppressedNotification(id: string): Promise<void> {
  const existing = await getClassifiedNotifications();
  const updated = existing.map((item) => (item.id === id ? { ...item, suppressed: false } : item));
  await AsyncStorage.setItem(NI_LOG_KEY, JSON.stringify(updated)).catch(() => {});
}

export async function whitelistPackageInNotificationIntel(packageName: string): Promise<void> {
  const settings = await getNotificationIntelSettings();
  const next = Array.from(new Set([...settings.whitelistedPackages, packageName]));
  await saveNotificationIntelSettings({ whitelistedPackages: next });
}

export async function buildNotificationDailySummary(): Promise<{
  total: number;
  suppressedCount: number;
  byCategory: Record<string, number>;
  summaryText: string;
}> {
  const items = await getClassifiedNotifications();
  const byCategory: Record<string, number> = {};
  let suppressedCount = 0;
  for (const item of items) {
    byCategory[item.category] = (byCategory[item.category] || 0) + 1;
    if (item.suppressed) suppressedCount += 1;
  }
  const summaryText =
    items.length === 0
      ? 'No notifications logged in Notification Intelligence yet. Critical alerts (OTPs, bank fraud, calls) are always safety-locked.'
      : `Analyzed ${items.length} notifications (${suppressedCount} held in Mindful Vault). Critical & Financial alerts remain protected.`;
  return { total: items.length, suppressedCount, byCategory, summaryText };
}
