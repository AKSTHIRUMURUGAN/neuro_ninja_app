import type { SuppressedNotification } from 'expo-app-blocker';

export type AppNotificationCategory =
  | 'Communication'
  | 'Social'
  | 'Productivity'
  | 'Study'
  | 'Media'
  | 'Utility'
  | 'General';

export interface AppNotificationGroup {
  packageName: string;
  appName: string;
  category: AppNotificationCategory;
  count: number;
  latestPostTime: number;
  latestFormattedTime: string;
  items: SuppressedNotification[];
}

export function inferAppNotificationCategory(
  packageName: string,
  appName: string
): AppNotificationCategory {
  const p = (packageName + ' ' + appName).toLowerCase();

  if (
    p.includes('whatsapp') ||
    p.includes('telegram') ||
    p.includes('signal') ||
    p.includes('message') ||
    p.includes('chat') ||
    p.includes('sms') ||
    p.includes('discord') ||
    p.includes('slack') ||
    p.includes('teams')
  ) {
    return 'Communication';
  }

  if (
    p.includes('instagram') ||
    p.includes('facebook') ||
    p.includes('twitter') ||
    p.includes('reddit') ||
    p.includes('threads') ||
    p.includes('snapchat') ||
    p.includes('tiktok') ||
    p.includes('linkedin')
  ) {
    return 'Social';
  }

  if (
    p.includes('gmail') ||
    p.includes('mail') ||
    p.includes('outlook') ||
    p.includes('calendar') ||
    p.includes('notion') ||
    p.includes('todo') ||
    p.includes('keep') ||
    p.includes('trello') ||
    p.includes('asana')
  ) {
    return 'Productivity';
  }

  if (
    p.includes('youtube') ||
    p.includes('spotify') ||
    p.includes('music') ||
    p.includes('netflix') ||
    p.includes('prime') ||
    p.includes('hulu') ||
    p.includes('hotstar')
  ) {
    return 'Media';
  }

  if (
    p.includes('study') ||
    p.includes('duolingo') ||
    p.includes('anki') ||
    p.includes('coursera') ||
    p.includes('udemy') ||
    p.includes('quiz')
  ) {
    return 'Study';
  }

  if (
    p.includes('uber') ||
    p.includes('zomato') ||
    p.includes('swiggy') ||
    p.includes('amazon') ||
    p.includes('bank') ||
    p.includes('pay')
  ) {
    return 'Utility';
  }

  return 'General';
}

/**
 * Removes duplicate notifications based on unique ID or identical
 * (packageName + title + body) content signature, preserving the newest entry.
 */
export function deduplicateNotifications(
  notifications: SuppressedNotification[]
): SuppressedNotification[] {
  if (!notifications || notifications.length === 0) return [];

  const map = new Map<string, SuppressedNotification>();

  for (const n of notifications) {
    const pkg = (n.packageName || '').trim().toLowerCase();
    const title = (n.title || '')
      .normalize('NFKD')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLowerCase();
    const body = (n.body || '')
      .normalize('NFKD')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLowerCase();

    // Primary exact content signature
    const sig = `${pkg}:::${title}:::${body}`;
    const id = n.id ? String(n.id).trim() : '';

    // Prefer content signature if non-trivial, otherwise fallback to id
    const primaryKey = sig.length > 5 ? sig : id;

    const existing = map.get(primaryKey);

    if (!existing || (n.postTime || 0) >= (existing.postTime || 0)) {
      map.set(primaryKey, n);
    }
  }

  // Second pass: if two notifications from same package have identical title and post times within 120 seconds, keep newest
  const dedupedList = Array.from(map.values()).sort((a, b) => (b.postTime || 0) - (a.postTime || 0));
  const finalCleaned: SuppressedNotification[] = [];
  const secondaryMap = new Map<string, SuppressedNotification>();

  for (const item of dedupedList) {
    const pkg = (item.packageName || '').trim().toLowerCase();
    const title = (item.title || '')
      .normalize('NFKD')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLowerCase();

    // Group near-duplicate alerts from same app with same title within 5 minutes
    const roundedTime = Math.floor((item.postTime || 0) / (5 * 60 * 1000));
    const titleTimeKey = `${pkg}:::${title}:::${roundedTime}`;

    if (!secondaryMap.has(titleTimeKey)) {
      secondaryMap.set(titleTimeKey, item);
      finalCleaned.push(item);
    }
  }

  return finalCleaned.sort((a, b) => (b.postTime || 0) - (a.postTime || 0));
}

/**
 * Groups a flat array of suppressed notifications by application package name.
 * Automatically cleanses duplicate alerts before grouping.
 * Sorts internal items by postTime descending (newest first).
 * Sorts groups by latestPostTime descending.
 */
export function groupNotificationsByApp(
  notifications: SuppressedNotification[]
): AppNotificationGroup[] {
  if (!notifications || notifications.length === 0) return [];

  const deduped = deduplicateNotifications(notifications);
  const map = new Map<string, SuppressedNotification[]>();

  for (const n of deduped) {
    const pkg = n.packageName || 'unknown';
    const list = map.get(pkg) || [];
    list.push(n);
    map.set(pkg, list);
  }

  const groups: AppNotificationGroup[] = [];

  for (const [pkg, items] of map.entries()) {
    // Sort items newest first
    items.sort((a, b) => (b.postTime || 0) - (a.postTime || 0));

    const newest = items[0];
    const appName = newest?.appName || pkg.split('.').pop() || 'Unknown App';
    const category = inferAppNotificationCategory(pkg, appName);

    groups.push({
      packageName: pkg,
      appName,
      category,
      count: items.length,
      latestPostTime: newest?.postTime || 0,
      latestFormattedTime: newest?.formattedTime || '',
      items,
    });
  }

  // Sort groups: newest notification on top
  groups.sort((a, b) => b.latestPostTime - a.latestPostTime);

  return groups;
}

export interface PaginationResult<T> {
  data: T[];
  hasMore: boolean;
  total: number;
  remaining: number;
  currentPage: number;
  pageSize: number;
}

/**
 * High-performance array pagination helper (10 by 10 chunking)
 */
export function paginateList<T>(
  items: T[],
  page: number = 1,
  pageSize: number = 10
): PaginationResult<T> {
  const safePage = Math.max(1, page);
  const total = items.length;
  const countToShow = safePage * pageSize;
  const data = items.slice(0, countToShow);
  const remaining = Math.max(0, total - countToShow);
  const hasMore = remaining > 0;

  return {
    data,
    hasMore,
    total,
    remaining,
    currentPage: safePage,
    pageSize,
  };
}

export type VaultNotificationCategory =
  | 'finance'
  | 'gmail_work'
  | 'otp_urgent'
  | 'messages'
  | 'social_promo';

export interface TodayNotificationAnalysis {
  totalToday: number;
  financeCount: number;
  gmailWorkCount: number;
  otpUrgentCount: number;
  importantGmailAlerts: SuppressedNotification[];
  detectedPayments: SuppressedNotification[];
  perAppSummary: { appName: string; packageName: string; count: number; highlight: string }[];
  digestHeadline: string;
}

const PROMO_OFFER_RE =
  /\b(refer\s*(?:&|and)?\s*earn|invite\s*(?:&|and)?\s*earn|referral|cashback\s+offer|flat\s*(?:rs\.?|inr|₹)?\s*\d+|up\s*to\s*(?:rs\.?|inr|₹)\s*\d+|win\s+up\s*to|mega\s+sale|flash\s+sale|loot\s+deal|discount|coupon|promo\s*code|voucher|shop\s+now|order\s+now|claim\s+now|grab\s+now|limited\s+time|ends\s+tonight|starting\s+at\s*(?:rs\.?|inr|₹)|under\s*(?:rs\.?|inr|₹)|\d+%\s*off|free\s+delivery|spin\s*&?\s*win|scratch\s+card)\b/i;
const FINANCE_VAULT_RE =
  /\b(debited|credited|spent|paid|received|withdrawn|deducted|transferred|refunded|utr|upi\s*ref|a\/c|acct|account\s*(?:no|xx)|emi\s+due|invoice|salary)\b/i;
const AMOUNT_OR_CURRENCY_RE = /(?:rs\.?|inr|₹)\s*[0-9]+/i;
const OTP_URGENT_RE =
  /\b(otp|one[\s-]?time|verification\s*code|2fa|security\s*alert|unauthorized|fraud|urgent|pin)\b/i;
const IMPORTANT_GMAIL_RE =
  /\b(important|urgent|invoice|payment|failed|declined|interview|offer|security|deadline|flight|order|statement|otp|verification|action\s*required|due)\b/i;

export function extractOtpCode(text: string): string | null {
  if (!OTP_URGENT_RE.test(text)) return null;
  const m = text.match(/\b([0-9]{4,8})\b/);
  return m ? m[1] : null;
}

export function isFinancialNotification(n: SuppressedNotification): boolean {
  const combined = `${n.appName || ''} ${n.title || ''} ${n.body || ''}`;
  if (PROMO_OFFER_RE.test(combined)) return false;
  return FINANCE_VAULT_RE.test(combined) && AMOUNT_OR_CURRENCY_RE.test(combined);
}

export function classifyVaultNotification(n: SuppressedNotification): VaultNotificationCategory {
  const pkgAndApp = `${n.packageName || ''} ${n.appName || ''}`.toLowerCase();
  const combined = `${pkgAndApp} ${n.title || ''} ${n.body || ''}`;

  if (PROMO_OFFER_RE.test(combined)) {
    return 'social_promo';
  }
  if (OTP_URGENT_RE.test(combined) && !FINANCE_VAULT_RE.test(combined)) {
    return 'otp_urgent';
  }
  if (
    isFinancialNotification(n) ||
    (/gpay|paisa|phonepe|paytm|bhim|super\.payments|cred/.test(pkgAndApp) &&
      FINANCE_VAULT_RE.test(combined))
  ) {
    return 'finance';
  }
  if (/gmail|mail|outlook|calendar|slack|teams|jira|notion/.test(pkgAndApp)) {
    return 'gmail_work';
  }
  if (/whatsapp|telegram|signal|messaging|mms|sms/.test(pkgAndApp)) {
    return 'messages';
  }
  return 'social_promo';
}

export function buildTodayNotificationAnalysis(
  notifications: SuppressedNotification[],
  appPackageFilter?: string
): TodayNotificationAnalysis {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startMs = startOfToday.getTime();

  const todayItems = deduplicateNotifications(notifications).filter((n) => {
    const inToday = !n.postTime || n.postTime >= startMs;
    const matchesApp = !appPackageFilter || appPackageFilter === 'ALL' || n.packageName === appPackageFilter;
    return inToday && matchesApp;
  });

  let financeCount = 0;
  let gmailWorkCount = 0;
  let otpUrgentCount = 0;
  const importantGmailAlerts: SuppressedNotification[] = [];
  const detectedPayments: SuppressedNotification[] = [];
  const appMap = new Map<string, { appName: string; packageName: string; items: SuppressedNotification[] }>();

  for (const n of todayItems) {
    const cat = classifyVaultNotification(n);
    if (cat === 'finance') {
      financeCount++;
      detectedPayments.push(n);
    } else if (cat === 'gmail_work') {
      gmailWorkCount++;
      const text = `${n.title || ''} ${n.body || ''}`;
      if (IMPORTANT_GMAIL_RE.test(text)) {
        importantGmailAlerts.push(n);
      }
    } else if (cat === 'otp_urgent') {
      otpUrgentCount++;
    }

    const pkg = n.packageName || 'unknown';
    const existing = appMap.get(pkg) ?? {
      appName: n.appName || pkg,
      packageName: pkg,
      items: [],
    };
    existing.items.push(n);
    appMap.set(pkg, existing);
  }

  const perAppSummary = Array.from(appMap.values())
    .sort((a, b) => b.items.length - a.items.length)
    .map((entry) => ({
      appName: entry.appName,
      packageName: entry.packageName,
      count: entry.items.length,
      highlight: entry.items[0]?.title || entry.items[0]?.body || '',
    }));

  const parts: string[] = [];
  if (todayItems.length === 0) {
    parts.push('No notifications held today — your focus is clean.');
  } else {
    parts.push(`${todayItems.length} held today across ${perAppSummary.length} app(s).`);
    if (importantGmailAlerts.length > 0) {
      parts.push(`${importantGmailAlerts.length} important Gmail/Work alert(s) flagged.`);
    }
    if (detectedPayments.length > 0) {
      parts.push(`${detectedPayments.length} payment/bank alert(s) ready for NeuroFinance.`);
    }
    if (otpUrgentCount > 0) {
      parts.push(`${otpUrgentCount} OTP/urgent alert(s) detected.`);
    }
  }

  return {
    totalToday: todayItems.length,
    financeCount,
    gmailWorkCount,
    otpUrgentCount,
    importantGmailAlerts: importantGmailAlerts.slice(0, 5),
    detectedPayments: detectedPayments.slice(0, 5),
    perAppSummary: perAppSummary.slice(0, 6),
    digestHeadline: parts.join(' '),
  };
}

