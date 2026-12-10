import { getDatabase, generateUuid } from '../database/database';
import {
  CustomCategory,
  FamilyMember,
  FinanceTransaction,
  SalaryProfile,
  EMIRecord,
  InvestmentRecord,
  AssetItem,
  LiabilityItem,
  FinancialGoal,
  FinancialProfile,
  EMISafetyInfo,
  NetWorthSummary,
  MajorCategoryGroup,
  TransactionType,
  PaymentMethod,
  DEFAULT_CUSTOM_CATEGORIES,
  DEFAULT_FAMILY_MEMBERS,
  InvestmentType,
  AssetCategory,
  LiabilityCategory,
  FinancialGoalCategory,
} from './finance-types';

export * from './finance-types';

// Backward compatibility types for v1 callers
export interface FinanceSalary {
  id: string;
  source: string;
  monthlyAmount: number;
  payDate: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceEmi {
  id: string;
  name: string;
  monthlyAmount: number;
  totalAmount: number;
  remainingAmount: number;
  dueDay: number;
  interestRate?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceInvestment {
  id: string;
  name: string;
  type: string;
  investedAmount: number;
  currentValue: number;
  returnsPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceNetWorthItem {
  id: string;
  title: string;
  type: 'asset' | 'liability';
  value: number;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceProfileLegacy {
  id: string;
  currency: string;
  monthlyBudget: number;
  savingsGoal: number;
  updatedAt: string;
}

export type FinanceProfile = FinanceProfileLegacy;

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 1. Categories Management (with Emoji / Image URL & Groups)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getCategories(): Promise<CustomCategory[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_categories ORDER BY is_system DESC, name ASC'
    );
    if (!rows || rows.length === 0) {
      return DEFAULT_CUSTOM_CATEGORIES;
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      iconType: (r.icon_type as 'emoji' | 'image') || 'emoji',
      iconValue: r.icon_value || 'ðŸ“Œ',
      group: (r.group_name as MajorCategoryGroup) || 'other',
      color: r.color || '#38BDF8',
      budgetLimit: r.budget_limit !== null ? Number(r.budget_limit) : undefined,
    }));
  } catch (err) {
    console.warn('[FinanceService] Error fetching categories:', err);
    return DEFAULT_CUSTOM_CATEGORIES;
  }
}

export async function saveCategory(cat: Partial<CustomCategory>): Promise<CustomCategory> {
  const db = await getDatabase();
  const id = cat.id || cat.name || generateUuid('cat');
  const now = new Date().toISOString();
  const name = cat.name || 'Unnamed Category';
  const iconType = cat.iconType || 'emoji';
  const iconValue = cat.iconValue || 'ðŸ“Œ';
  const group = cat.group || 'personal';
  const color = cat.color || '#38BDF8';
  const budgetLimit = cat.budgetLimit ?? null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_categories (id, name, icon_type, icon_value, group_name, color, budget_limit, is_system, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         icon_type = excluded.icon_type,
         icon_value = excluded.icon_value,
         group_name = excluded.group_name,
         color = excluded.color,
         budget_limit = excluded.budget_limit`,
      id,
      name,
      iconType,
      iconValue,
      group,
      color,
      budgetLimit,
      now
    );

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_category', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, name, iconType, iconValue, group, color, budgetLimit }),
      now
    );
  });

  return {
    id,
    name,
    iconType,
    iconValue,
    group,
    color,
    budgetLimit: budgetLimit ?? undefined,
  };
}

export async function deleteCategory(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_categories WHERE id = ?', id);
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_category', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 2. Persona / Family Members Management
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getFamilyMembers(): Promise<FamilyMember[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_members ORDER BY is_default DESC, name ASC'
    );
    if (!rows || rows.length === 0) {
      return DEFAULT_FAMILY_MEMBERS;
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      relationship: r.relationship,
      avatarEmoji: r.avatar_emoji || 'ðŸ‘¤',
      avatarType: (r.avatar_type as 'emoji' | 'image' | 'icon') || 'emoji',
      avatarUrl: r.avatar_url || undefined,
      iconName: r.icon_name || undefined,
      color: r.color || '#38BDF8',
      isCustom: Boolean(r.is_custom),
      isDefault: Boolean(r.is_default),
    }));
  } catch (err) {
    console.warn('[FinanceService] Error fetching family members:', err);
    return DEFAULT_FAMILY_MEMBERS;
  }
}

export async function saveFamilyMember(member: Partial<FamilyMember>): Promise<FamilyMember> {
  const db = await getDatabase();
  const id = member.id || generateUuid('member');
  const now = new Date().toISOString();
  const name = member.name || 'Member';
  const relationship = member.relationship || 'other';
  const avatarEmoji = member.avatarEmoji || 'ðŸ‘¤';
  const avatarType = member.avatarType || 'emoji';
  const avatarUrl = member.avatarUrl || null;
  const iconName = member.iconName || null;
  const color = member.color || '#38BDF8';
  const isCustom = member.isCustom ? 1 : 0;
  const isDefault = member.isDefault ? 1 : 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_members (id, name, relationship, avatar_emoji, avatar_type, avatar_url, icon_name, color, is_custom, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         relationship = excluded.relationship,
         avatar_emoji = excluded.avatar_emoji,
         avatar_type = excluded.avatar_type,
         avatar_url = excluded.avatar_url,
         icon_name = excluded.icon_name,
         color = excluded.color`,
      id,
      name,
      relationship,
      avatarEmoji,
      avatarType,
      avatarUrl,
      iconName,
      color,
      isCustom,
      isDefault,
      now
    );

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_member', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, name, relationship, avatarEmoji, avatarType, avatarUrl, iconName, color }),
      now
    );
  });

  return {
    id,
    name,
    relationship,
    avatarEmoji,
    avatarType,
    avatarUrl: avatarUrl || undefined,
    iconName: iconName || undefined,
    color,
    isCustom: Boolean(isCustom),
    isDefault: Boolean(isDefault),
  };
}

export async function deleteFamilyMember(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_members WHERE id = ?', id);
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_member', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 3. Transactions V2 Engine (Hierarchical, Spent-On Persona, Methods)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getTransactionsV2(filter?: {
  type?: TransactionType;
  category?: string;
  categoryGroup?: MajorCategoryGroup;
  spentOn?: string;
  paymentMethod?: PaymentMethod;
  month?: string; // YYYY-MM
  timeRange?: '7d' | '30d' | '90d' | '1y' | 'all';
  workspace?: 'personal' | 'business';
  limit?: number;
}): Promise<FinanceTransaction[]> {
  const db = await getDatabase();
  const conditions: string[] = [];
  const params: any[] = [];

  if (filter?.type) {
    conditions.push('type = ?');
    params.push(filter.type);
  }
  if (filter?.category) {
    conditions.push('category = ?');
    params.push(filter.category);
  }
  if (filter?.categoryGroup) {
    conditions.push('category_group = ?');
    params.push(filter.categoryGroup);
  }
  if (filter?.spentOn) {
    conditions.push('spent_on = ?');
    params.push(filter.spentOn);
  }
  if (filter?.paymentMethod) {
    conditions.push('payment_method = ?');
    params.push(filter.paymentMethod);
  }
  if (filter?.month) {
    conditions.push("strftime('%Y-%m', date) = ?");
    params.push(filter.month);
  }
  if (filter?.timeRange && filter.timeRange !== 'all') {
    const days = filter.timeRange === '7d' ? 7 : filter.timeRange === '30d' ? 30 : filter.timeRange === '90d' ? 90 : 365;
    conditions.push(`date >= date('now', '-${days} days')`);
  }
  if (filter?.workspace) {
    conditions.push("COALESCE(workspace, 'personal') = ?");
    params.push(filter.workspace);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitClause = filter?.limit ? `LIMIT ${filter.limit}` : '';

  try {
    const rows = await db.getAllAsync<any>(
      `SELECT * FROM finance_transactions_v2 ${whereClause} ORDER BY date DESC, created_at DESC ${limitClause}`,
      ...params
    );

    return rows.map((r) => ({
      id: r.id,
      amount: Number(r.amount),
      type: r.type as TransactionType,
      category: r.category,
      categoryGroup: (r.category_group as MajorCategoryGroup) || undefined,
      spentOn: r.spent_on || 'personal',
      paymentMethod: (r.payment_method as PaymentMethod) || 'upi',
      date: r.date,
      description: r.description || undefined,
      linkedGoalId: r.linked_goal_id || undefined,
      tags: r.tags_json ? JSON.parse(r.tags_json) : [],
      source: (r.source as any) || 'manual',
      merchantName: r.merchant_name || undefined,
      utrRef: r.utr_ref || undefined,
      receiptUrl: r.receipt_url || undefined,
      confidence: r.confidence !== null && r.confidence !== undefined ? Number(r.confidence) : 1.0,
      isVerified: r.is_verified === undefined || r.is_verified === null ? true : r.is_verified === 1,
      accountId: r.account_id || undefined,
      isSelfTransfer: r.is_self_transfer === 1,
      linkedTransactionId: r.linked_transaction_id || undefined,
      workspace: (r.workspace as 'personal' | 'business') || 'personal',
      tripId: r.trip_id || undefined,
      subcategory: r.subcategory || undefined,
      isRefund: r.is_refund === 1,
      refundOfId: r.refund_of_id || undefined,
      splitGroupId: r.split_group_id || undefined,
      isRecurring: r.is_recurring === 1,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      syncStatus: (r.sync_status as 'synced' | 'pending' | 'error') || 'synced',
    }));
  } catch (err) {
    console.warn('[FinanceService] Error fetching v2 transactions:', err);
    return [];
  }
}

export async function saveTransactionV2(t: Partial<FinanceTransaction>): Promise<FinanceTransaction> {
  const db = await getDatabase();
  const id = t.id || generateUuid('tx');
  const now = new Date().toISOString();
  const amount = Number(t.amount) || 0;
  const type: TransactionType = t.type || 'expense';
  const category = t.category || 'Other';
  const categoryGroup = t.categoryGroup || 'other';
  const spentOn = t.spentOn || 'personal';
  const paymentMethod: PaymentMethod = t.paymentMethod || 'upi';
  const date = t.date || now.split('T')[0];
  const description = t.description || null;
  const linkedGoalId = t.linkedGoalId || null;
  const tagsJson = JSON.stringify(t.tags || []);
  const isRecurring = t.isRecurring ? 1 : 0;
  const receiptUrl = t.receiptUrl || null;
  const source = t.source || 'manual';
  const merchantName = t.merchantName || null;
  const utrRef = t.utrRef || null;
  const confidence = t.confidence ?? 1.0;
  const isVerified = t.isVerified === false ? 0 : 1;
  const accountId = t.accountId || null;
  const isSelfTransfer = t.isSelfTransfer || type === 'transfer' ? 1 : 0;
  const linkedTransactionId = t.linkedTransactionId || null;
  const workspace = t.workspace || 'personal';
  const tripId = t.tripId || null;
  const subcategory = t.subcategory || null;
  const isRefund = t.isRefund ? 1 : 0;
  const refundOfId = t.refundOfId || null;
  const splitGroupId = t.splitGroupId || null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_transactions_v2 (
         id, amount, type, category, category_group, spent_on, payment_method,
         date, description, linked_goal_id, tags_json, is_recurring, receipt_url,
         source, merchant_name, utr_ref, confidence, is_verified,
         account_id, is_self_transfer, linked_transaction_id, workspace, trip_id,
         subcategory, is_refund, refund_of_id, split_group_id,
         created_at, updated_at, sync_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
       ON CONFLICT(id) DO UPDATE SET
         amount = excluded.amount,
         type = excluded.type,
         category = excluded.category,
         category_group = excluded.category_group,
         spent_on = excluded.spent_on,
         payment_method = excluded.payment_method,
         date = excluded.date,
         description = excluded.description,
         linked_goal_id = excluded.linked_goal_id,
         tags_json = excluded.tags_json,
         is_recurring = excluded.is_recurring,
         receipt_url = COALESCE(excluded.receipt_url, finance_transactions_v2.receipt_url),
         source = excluded.source,
         merchant_name = COALESCE(excluded.merchant_name, finance_transactions_v2.merchant_name),
         utr_ref = COALESCE(excluded.utr_ref, finance_transactions_v2.utr_ref),
         confidence = excluded.confidence,
         is_verified = excluded.is_verified,
         account_id = COALESCE(excluded.account_id, finance_transactions_v2.account_id),
         is_self_transfer = excluded.is_self_transfer,
         linked_transaction_id = COALESCE(excluded.linked_transaction_id, finance_transactions_v2.linked_transaction_id),
         workspace = excluded.workspace,
         trip_id = COALESCE(excluded.trip_id, finance_transactions_v2.trip_id),
         subcategory = excluded.subcategory,
         is_refund = excluded.is_refund,
         refund_of_id = excluded.refund_of_id,
         split_group_id = excluded.split_group_id,
         updated_at = excluded.updated_at,
         sync_status = 'pending'`,
      id,
      amount,
      type,
      category,
      categoryGroup,
      spentOn,
      paymentMethod,
      date,
      description,
      linkedGoalId,
      tagsJson,
      isRecurring,
      receiptUrl,
      source,
      merchantName,
      utrRef,
      confidence,
      isVerified,
      accountId,
      isSelfTransfer,
      linkedTransactionId,
      workspace,
      tripId,
      subcategory,
      isRefund,
      refundOfId,
      splitGroupId,
      t.createdAt || now,
      now
    );

    // Also mirror to legacy table for zero regression with older components
    try {
      await db.runAsync(
        `INSERT INTO finance_transactions (id, amount, type, category, payment_method, date, description, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET amount = excluded.amount, type = excluded.type, category = excluded.category, date = excluded.date`,
        id,
        amount,
        type === 'income' ? 'income' : 'expense',
        category,
        paymentMethod,
        date,
        description,
        tagsJson,
        t.createdAt || now,
        now
      );
    } catch {
      // ignore legacy mirror error
    }

    try {
      const { unifiedGamificationEngine } = await import('../gamification/unified-gamification-engine');
      await unifiedGamificationEngine.awardDomainMastery('finance', 20, 15, {
        id: 'badge_finance_newbie',
        title: 'Finance Newbie',
        description: 'Logged your first disciplined financial transaction.',
        icon: 'cash-check',
      });
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_transaction', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({
        id,
        amount,
        type,
        category,
        categoryGroup,
        spentOn,
        paymentMethod,
        date,
        description,
        linkedGoalId,
      }),
      now
    );
  });

  return {
    id,
    amount,
    type,
    category,
    categoryGroup,
    spentOn,
    paymentMethod,
    date,
    description: description || undefined,
    linkedGoalId: linkedGoalId || undefined,
    tags: t.tags || [],
    createdAt: t.createdAt || now,
    updatedAt: now,
    syncStatus: 'pending',
  };
}

export async function deleteTransactionV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_transactions_v2 WHERE id = ?', id);
    try {
      await db.runAsync('DELETE FROM finance_transactions WHERE id = ?', id);
    } catch {
      // ignore
    }
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_transaction', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 4. Multi-Person Salary Manager (Gross, Basic, HRA, PF, PT, TDS)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getSalariesV2(): Promise<SalaryProfile[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_salaries_v2 ORDER BY gross_salary DESC, person_name ASC'
    );
    return rows.map((r) => {
      const gross = Number(r.gross_salary || 0);
      const basic = Number(r.basic_pay || 0);
      const hra = Number(r.hra || 0);
      const deductions = r.deductions_json
        ? JSON.parse(r.deductions_json)
        : { pf: 0, pt: 0, tds: 0, insurance: 0, other: 0 };
      const net = Number(r.net_in_hand || 0);
      const sides = r.side_incomes_json ? JSON.parse(r.side_incomes_json) : [];
      const sideIncomeVal = Array.isArray(sides)
        ? sides.reduce((acc: number, s: any) => acc + (Number(s.monthlyAmount) || 0), 0)
        : 0;

      return {
        id: r.id,
        memberId: r.id,
        memberName: r.person_name,
        relationship: 'self',
        incomeType: 'salary',
        monthlyGross: gross,
        basicPay: basic,
        hra: hra,
        specialAllowance: Number(r.special_allowance || 0),
        deductions,
        inHandSalary: net,
        sideIncome: sideIncomeVal,
        payDate: Number(r.pay_day || 1),
        effectiveDate: new Date().toISOString().substring(0, 7),
        isActive: true,
        createdAt: r.updated_at,
        updatedAt: r.updated_at,
      };
    });
  } catch (err) {
    console.warn('[FinanceService] Error fetching salaries:', err);
    return [];
  }
}

export async function saveSalaryV2(salary: Partial<SalaryProfile>): Promise<SalaryProfile> {
  const db = await getDatabase();
  const id = salary.id || generateUuid('sal');
  const now = new Date().toISOString();
  const personName = salary.memberName || 'Primary Earner';
  const gross = Number(salary.monthlyGross) || 0;
  const basic = Number(salary.basicPay) || Math.round(gross * 0.5);
  const hra = Number(salary.hra) || Math.round(basic * 0.5);
  const specialAllowance = Number(salary.specialAllowance) || Math.max(0, gross - basic - hra);
  const deductions = salary.deductions || { pf: 1800, pt: 200, tds: 0, insurance: 0, other: 0 };
  const totalDeductions =
    (deductions.pf || 0) +
    (deductions.pt || 0) +
    (deductions.tds || 0) +
    (deductions.insurance || 0) +
    (deductions.other || 0);
  const netInHand = Math.max(0, gross - totalDeductions);
  const payDay = Number(salary.payDate) || 1;
  const sideIncomeVal = Number(salary.sideIncome) || 0;
  const sideIncomes = [{ source: 'Side Gig', monthlyAmount: sideIncomeVal }];

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_salaries_v2 (
         id, person_name, gross_salary, basic_pay, hra, special_allowance,
         deductions_json, net_in_hand, pay_day, side_incomes_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         person_name = excluded.person_name,
         gross_salary = excluded.gross_salary,
         basic_pay = excluded.basic_pay,
         hra = excluded.hra,
         special_allowance = excluded.special_allowance,
         deductions_json = excluded.deductions_json,
         net_in_hand = excluded.net_in_hand,
         pay_day = excluded.pay_day,
         side_incomes_json = excluded.side_incomes_json,
         updated_at = excluded.updated_at`,
      id,
      personName,
      gross,
      basic,
      hra,
      specialAllowance,
      JSON.stringify(deductions),
      netInHand,
      payDay,
      JSON.stringify(sideIncomes),
      now
    );

    // Legacy mirror
    try {
      await db.runAsync(
        `INSERT INTO finance_salaries (id, source, monthly_amount, pay_date, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET monthly_amount = excluded.monthly_amount, source = excluded.source`,
        id,
        personName,
        netInHand,
        payDay,
        now,
        now
      );
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_salary', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, personName, gross, netInHand, deductions, payDay, sideIncomes }),
      now
    );
  });

  return {
    id,
    memberId: id,
    memberName: personName,
    relationship: salary.relationship || 'self',
    incomeType: salary.incomeType || 'salary',
    monthlyGross: gross,
    basicPay: basic,
    hra,
    specialAllowance,
    deductions,
    inHandSalary: netInHand,
    sideIncome: sideIncomeVal,
    payDate: payDay,
    effectiveDate: salary.effectiveDate || now.substring(0, 7),
    isActive: true,
    createdAt: salary.createdAt || now,
    updatedAt: now,
  };
}

export async function deleteSalaryV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_salaries_v2 WHERE id = ?', id);
    try {
      await db.runAsync('DELETE FROM finance_salaries WHERE id = ?', id);
    } catch {
      // ignore
    }
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_salary', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

export async function getCombinedHouseholdIncome(): Promise<{
  totalGross: number;
  totalInHand: number;
  totalDeductions: number;
  totalSideIncome: number;
  effectiveTotalMonthlyIncome: number;
  profiles: SalaryProfile[];
}> {
  const profiles = await getSalariesV2();
  let totalGross = 0;
  let totalInHand = 0;
  let totalDeductions = 0;
  let totalSideIncome = 0;

  for (const p of profiles) {
    totalGross += p.monthlyGross;
    totalInHand += p.inHandSalary;
    const ded =
      (p.deductions.pf || 0) +
      (p.deductions.pt || 0) +
      (p.deductions.tds || 0) +
      (p.deductions.insurance || 0) +
      (p.deductions.other || 0);
    totalDeductions += ded;
    totalSideIncome += p.sideIncome || 0;
  }

  return {
    totalGross,
    totalInHand,
    totalDeductions,
    totalSideIncome,
    effectiveTotalMonthlyIncome: totalInHand + totalSideIncome,
    profiles,
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 5. Loan & EMI Engine with 40% DTI Safety & Loan Affordability Simulator
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function calculateEMI(
  principal: number,
  annualRate: number,
  tenureMonths: number
): { monthlyEMI: number; totalInterest: number; totalPayable: number } {
  if (principal <= 0 || tenureMonths <= 0) {
    return { monthlyEMI: 0, totalInterest: 0, totalPayable: 0 };
  }
  if (annualRate <= 0) {
    const monthlyEMI = Math.round(principal / tenureMonths);
    return { monthlyEMI, totalInterest: 0, totalPayable: principal };
  }

  const r = annualRate / 12 / 100;
  const emi = (principal * r * Math.pow(1 + r, tenureMonths)) / (Math.pow(1 + r, tenureMonths) - 1);
  const roundedEMI = Math.round(emi);
  const totalPayable = roundedEMI * tenureMonths;
  const totalInterest = Math.max(0, totalPayable - principal);

  return {
    monthlyEMI: roundedEMI,
    totalInterest,
    totalPayable,
  };
}

export async function getEmisV2(): Promise<EMIRecord[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      "SELECT * FROM finance_emis_v2 WHERE status != 'closed' ORDER BY monthly_emi DESC"
    );
    return rows.map((r) => {
      const tenure = Number(r.tenure_months || 12);
      const paid = Number(r.paid_installments || 0);
      const remaining = Math.max(0, tenure - paid);

      return {
        id: r.id,
        loanName: r.name,
        obligationType: r.obligation_type || 'term_loan',
        loanType: r.loan_type || 'personal',
        borrowerMember: r.borrowed_from || 'Self',
        lenderName: r.lender || 'Bank',
        principalAmount: Number(r.principal),
        interestRate: Number(r.interest_rate),
        tenureMonths: tenure,
        emiAmount: Number(r.monthly_emi),
        startDate: r.start_date,
        dueDayOfMonth: Number(r.due_day || 5),
        monthsPaid: paid,
        remainingMonths: remaining,
        outstandingPrincipal: Number(r.current_balance),
        repaymentHistory: r.repayment_history_json ? JSON.parse(r.repayment_history_json) : [],
        isActive: r.status === 'active',
        createdAt: r.created_at,
        updatedAt: r.created_at,
      };
    });
  } catch (err) {
    console.warn('[FinanceService] Error fetching EMIs:', err);
    return [];
  }
}

export async function saveEmiV2(emi: Partial<EMIRecord>): Promise<EMIRecord> {
  const db = await getDatabase();
  const id = emi.id || generateUuid('emi');
  const now = new Date().toISOString();
  const name = emi.loanName || 'Personal Loan';
  const obligationType = emi.obligationType || 'term_loan';
  const loanType = emi.loanType || 'personal';
  const principal = Number(emi.principalAmount) || 0;
  const currentBalance = Number(emi.outstandingPrincipal ?? principal);
  const interestRate = Number(emi.interestRate) || 10.5;
  const tenureMonths = Number(emi.tenureMonths) || 12;
  const calc = calculateEMI(principal, interestRate, tenureMonths);
  const monthlyEMI = Number(emi.emiAmount) || calc.monthlyEMI;
  const startDate = emi.startDate || now.split('T')[0];
  const paidInstallments = Number(emi.monthsPaid) || 0;
  const dueDay = Number(emi.dueDayOfMonth) || 5;
  const lender = emi.lenderName || 'Bank';
  const borrowedFrom = emi.borrowerMember || null;
  const status = emi.isActive === false ? 'closed' : 'active';
  const historyJson = JSON.stringify(emi.repaymentHistory || []);

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_emis_v2 (
         id, name, obligation_type, loan_type, principal, current_balance,
         interest_rate, monthly_emi, start_date, end_date, tenure_months,
         paid_installments, due_day, lender, borrowed_from, status, repayment_history_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         obligation_type = excluded.obligation_type,
         loan_type = excluded.loan_type,
         principal = excluded.principal,
         current_balance = excluded.current_balance,
         interest_rate = excluded.interest_rate,
         monthly_emi = excluded.monthly_emi,
         start_date = excluded.start_date,
         end_date = excluded.end_date,
         tenure_months = excluded.tenure_months,
         paid_installments = excluded.paid_installments,
         due_day = excluded.due_day,
         lender = excluded.lender,
         borrowed_from = excluded.borrowed_from,
         status = excluded.status,
         repayment_history_json = excluded.repayment_history_json`,
      id,
      name,
      obligationType,
      loanType,
      principal,
      currentBalance,
      interestRate,
      monthlyEMI,
      startDate,
      startDate,
      tenureMonths,
      paidInstallments,
      dueDay,
      lender,
      borrowedFrom,
      status,
      historyJson,
      emi.createdAt || now
    );

    // Legacy mirror
    try {
      await db.runAsync(
        `INSERT INTO finance_emis (id, name, monthly_amount, total_amount, remaining_amount, due_day, interest_rate, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET monthly_amount = excluded.monthly_amount, remaining_amount = excluded.remaining_amount`,
        id,
        name,
        monthlyEMI,
        principal,
        currentBalance,
        dueDay,
        interestRate,
        now,
        now
      );
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_emi', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, name, obligationType, loanType, principal, monthlyEMI, currentBalance, lender, status }),
      now
    );
  });

  return {
    id,
    loanName: name,
    obligationType,
    loanType,
    borrowerMember: borrowedFrom || 'Self',
    lenderName: lender,
    principalAmount: principal,
    interestRate,
    tenureMonths,
    emiAmount: monthlyEMI,
    startDate,
    dueDayOfMonth: dueDay,
    monthsPaid: paidInstallments,
    remainingMonths: Math.max(0, tenureMonths - paidInstallments),
    outstandingPrincipal: currentBalance,
    isActive: status === 'active',
    createdAt: emi.createdAt || now,
    updatedAt: now,
  };
}

export async function deleteEmiV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_emis_v2 WHERE id = ?', id);
    try {
      await db.runAsync('DELETE FROM finance_emis WHERE id = ?', id);
    } catch {
      // ignore
    }
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_emi', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

export async function getEMISafety(): Promise<EMISafetyInfo> {
  const emis = await getEmisV2();
  const { effectiveTotalMonthlyIncome } = await getCombinedHouseholdIncome();

  const totalMonthlyEMI = emis.reduce((sum, e) => sum + e.emiAmount, 0);
  const monthlyIncome = effectiveTotalMonthlyIncome > 0 ? effectiveTotalMonthlyIncome : 50000;
  const dtiPercentage = (totalMonthlyEMI / monthlyIncome) * 100;
  const maxSafeMonthlyEMI = Math.round(monthlyIncome * 0.4);
  const remainingBorrowingCapacity = Math.max(0, maxSafeMonthlyEMI - totalMonthlyEMI);

  let status: 'safe' | 'moderate' | 'critical' = 'safe';
  if (dtiPercentage > 50) {
    status = 'critical';
  } else if (dtiPercentage > 40) {
    status = 'moderate';
  }

  return {
    maxSafeEMI: maxSafeMonthlyEMI,
    remainingCapacity: remainingBorrowingCapacity,
    status,
    percentage: Math.round(dtiPercentage * 10) / 10,
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 6. Investments Engine (Mutual Funds, SIPs, Stocks, Gold, Crypto)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getInvestmentsV2(): Promise<InvestmentRecord[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_investments_v2 ORDER BY current_value DESC'
    );
    return rows.map((r) => {
      const invested = Number(r.invested_amount || 0);
      const current = Number(r.current_value || 0);
      const returns = invested > 0 ? ((current - invested) / invested) * 100 : 0;

      return {
        id: r.id,
        name: r.name,
        type: (r.type as InvestmentType) || 'mutual_funds',
        investedAmount: invested,
        currentValue: current,
        returnsPercent: Math.round(returns * 10) / 10,
        sipAmount: r.sip_amount !== null ? Number(r.sip_amount) : undefined,
        sipDayOfMonth: r.sip_date !== null ? Number(r.sip_date) : undefined,
        platform: r.folio_or_account || undefined,
        linkedGoalId: r.linked_goal_id || undefined,
        units: r.units !== null && r.units !== undefined ? Number(r.units) : undefined,
        maturityDate: r.maturity_date || undefined,
        interestRate: r.interest_rate !== null && r.interest_rate !== undefined ? Number(r.interest_rate) : undefined,
        isEtf: r.is_etf === 1,
        purchaseDate: (r.updated_at || new Date().toISOString()).substring(0, 10),
        notes: r.notes || undefined,
        createdAt: r.updated_at,
        updatedAt: r.updated_at,
      };
    });
  } catch (err) {
    console.warn('[FinanceService] Error fetching investments:', err);
    return [];
  }
}

export async function saveInvestmentV2(inv: Partial<InvestmentRecord>): Promise<InvestmentRecord> {
  const db = await getDatabase();
  const id = inv.id || generateUuid('inv');
  const now = new Date().toISOString();
  const name = inv.name || 'Mutual Fund SIP';
  const type: InvestmentType = inv.type || 'mutual_funds';
  const investedAmount = Number(inv.investedAmount) || 0;
  const currentValue = Number(inv.currentValue ?? investedAmount);
  const sipAmount = inv.sipAmount !== undefined ? Number(inv.sipAmount) : null;
  const sipDate = inv.sipDayOfMonth !== undefined ? Number(inv.sipDayOfMonth) : null;
  const folioOrAccount = inv.platform || null;
  const notes = inv.notes || null;
  const linkedGoalId = inv.linkedGoalId || null;
  const units = inv.units !== undefined ? Number(inv.units) : null;
  const maturityDate = inv.maturityDate || null;
  const interestRate = inv.interestRate !== undefined ? Number(inv.interestRate) : null;
  const isEtf = inv.isEtf ? 1 : 0;
  const returns = investedAmount > 0 ? ((currentValue - investedAmount) / investedAmount) * 100 : 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_investments_v2 (
         id, name, type, invested_amount, current_value, sip_amount, sip_date, folio_or_account,
         linked_goal_id, units, maturity_date, interest_rate, is_etf, notes, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         type = excluded.type,
         invested_amount = excluded.invested_amount,
         current_value = excluded.current_value,
         sip_amount = excluded.sip_amount,
         sip_date = excluded.sip_date,
         folio_or_account = excluded.folio_or_account,
         linked_goal_id = excluded.linked_goal_id,
         units = excluded.units,
         maturity_date = excluded.maturity_date,
         interest_rate = excluded.interest_rate,
         is_etf = excluded.is_etf,
         notes = excluded.notes,
         updated_at = excluded.updated_at`,
      id,
      name,
      type,
      investedAmount,
      currentValue,
      sipAmount,
      sipDate,
      folioOrAccount,
      linkedGoalId,
      units,
      maturityDate,
      interestRate,
      isEtf,
      notes,
      now
    );

    // Legacy mirror
    try {
      await db.runAsync(
        `INSERT INTO finance_investments (id, name, type, invested_amount, current_value, returns_percent, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET invested_amount = excluded.invested_amount, current_value = excluded.current_value, returns_percent = excluded.returns_percent`,
        id,
        name,
        type,
        investedAmount,
        currentValue,
        returns,
        now,
        now
      );
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_investment', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, name, type, investedAmount, currentValue, sipAmount, sipDate }),
      now
    );
  });

  return {
    id,
    name,
    type,
    investedAmount,
    currentValue,
    returnsPercent: Math.round(returns * 10) / 10,
    sipAmount: sipAmount !== null ? sipAmount : undefined,
    sipDayOfMonth: sipDate !== null ? sipDate : undefined,
    purchaseDate: inv.purchaseDate || now.substring(0, 10),
    notes: notes || undefined,
    createdAt: inv.createdAt || now,
    updatedAt: now,
  };
}

export async function deleteInvestmentV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_investments_v2 WHERE id = ?', id);
    try {
      await db.runAsync('DELETE FROM finance_investments WHERE id = ?', id);
    } catch {
      // ignore
    }
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_investment', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

export async function getInvestmentSummary(): Promise<{
  totalInvested: number;
  totalCurrent: number;
  totalReturns: number;
  returnsPercentage: number;
  sipTotal: number;
  byAssetClass: { type: string; label: string; current: number; percentage: number; color: string }[];
}> {
  const list = await getInvestmentsV2();
  let totalInvested = 0;
  let totalCurrent = 0;
  let sipTotal = 0;

  const typeMap = new Map<string, number>();

  for (const inv of list) {
    totalInvested += inv.investedAmount;
    totalCurrent += inv.currentValue;
    if (inv.sipAmount) {
      sipTotal += inv.sipAmount;
    }
    typeMap.set(inv.type, (typeMap.get(inv.type) || 0) + inv.currentValue);
  }

  const totalReturns = totalCurrent - totalInvested;
  const returnsPercentage = totalInvested > 0 ? (totalReturns / totalInvested) * 100 : 0;

  const colorMap: Record<string, { label: string; color: string }> = {
    mutual_funds: { label: 'Mutual Funds', color: '#10B981' },
    stocks: { label: 'Stocks', color: '#38BDF8' },
    crypto: { label: 'Crypto', color: '#F97316' },
    gold: { label: 'Gold / SGB', color: '#F59E0B' },
    ppf: { label: 'PPF', color: '#8B5CF6' },
    epf: { label: 'EPF', color: '#A855F7' },
    nps: { label: 'NPS', color: '#0EA5E9' },
    fd: { label: 'FD & RD', color: '#06B6D4' },
    real_estate: { label: 'Real Estate', color: '#EC4899' },
    other: { label: 'Other', color: '#64748B' },
  };

  const byAssetClass = Array.from(typeMap.entries()).map(([type, current]) => {
    const meta = colorMap[type] || { label: type, color: '#64748B' };
    return {
      type,
      label: meta.label,
      current,
      percentage: totalCurrent > 0 ? Math.round((current / totalCurrent) * 1000) / 10 : 0,
      color: meta.color,
    };
  });

  return {
    totalInvested,
    totalCurrent,
    totalReturns,
    returnsPercentage: Math.round(returnsPercentage * 10) / 10,
    sipTotal,
    byAssetClass,
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 7. Net Worth Engine (Itemized Assets & Debts + Automatic Aggregation)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getNetWorthItemsV2(): Promise<{
  assets: AssetItem[];
  liabilities: LiabilityItem[];
}> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_networth_items_v2 ORDER BY amount DESC'
    );
    const assets: AssetItem[] = [];
    const liabilities: LiabilityItem[] = [];

    for (const r of rows) {
      if (r.item_type === 'asset') {
        assets.push({
          id: r.id,
          name: r.name,
          category: (r.category as AssetCategory) || 'bank_cash',
          value: Number(r.amount),
          owner: 'Self',
          notes: r.notes || undefined,
          createdAt: r.updated_at,
          updatedAt: r.updated_at,
        });
      } else {
        liabilities.push({
          id: r.id,
          name: r.name,
          category: (r.category as LiabilityCategory) || 'personal_loan',
          totalOutstanding: Number(r.amount),
          borrower: 'Self',
          notes: r.notes || undefined,
          createdAt: r.updated_at,
          updatedAt: r.updated_at,
        });
      }
    }
    return { assets, liabilities };
  } catch (err) {
    console.warn('[FinanceService] Error fetching net worth items:', err);
    return { assets: [], liabilities: [] };
  }
}

export async function saveNetWorthItemV2(
  item: {
    id?: string;
    name?: string;
    category?: AssetCategory | LiabilityCategory | string;
    value?: number;
    totalOutstanding?: number;
    notes?: string;
    owner?: string;
    borrower?: string;
  },
  itemType: 'asset' | 'liability'
): Promise<void> {
  const db = await getDatabase();
  const id = item.id || generateUuid('nw');
  const now = new Date().toISOString();
  const name = item.name || 'Net Worth Item';
  const category = item.category || (itemType === 'asset' ? 'bank_cash' : 'personal_loan');
  const amount = Number(item.value ?? item.totalOutstanding ?? 0);
  const notes = item.notes || null;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_networth_items_v2 (id, item_type, name, category, amount, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         category = excluded.category,
         amount = excluded.amount,
         notes = excluded.notes,
         updated_at = excluded.updated_at`,
      id,
      itemType,
      name,
      category,
      amount,
      notes,
      now
    );

    // Legacy mirror
    try {
      await db.runAsync(
        `INSERT INTO finance_networth (id, title, type, value, category, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET value = excluded.value, title = excluded.title`,
        id,
        name,
        itemType,
        amount,
        category,
        now,
        now
      );
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_networth', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, itemType, name, category, amount, notes }),
      now
    );
  });
}

export async function deleteNetWorthItemV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_networth_items_v2 WHERE id = ?', id);
    try {
      await db.runAsync('DELETE FROM finance_networth WHERE id = ?', id);
    } catch {
      // ignore
    }
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_networth', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

export async function getNetWorthSummaryV2(): Promise<NetWorthSummary> {
  const { assets, liabilities } = await getNetWorthItemsV2();
  const investments = await getInvestmentsV2();
  const emis = await getEmisV2();
  const profile = await getProfileV2();

  let totalManualAssets = assets.reduce((sum, a) => sum + a.value, 0);
  let totalInvestmentsValue = investments.reduce((sum, i) => sum + i.currentValue, 0);
  let totalAssets = totalManualAssets + totalInvestmentsValue;

  let totalManualLiabilities = liabilities.reduce((sum, l) => sum + l.totalOutstanding, 0);
  let totalLoanOutstanding = emis.reduce((sum, e) => sum + e.outstandingPrincipal, 0);
  let totalLiabilities = totalManualLiabilities + totalLoanOutstanding;

  let netWorth = totalAssets - totalLiabilities;

  // Liquid cash assets (bank_cash)
  const liquidCash = assets
    .filter((a) => a.category === 'bank_cash')
    .reduce((sum, a) => sum + a.value, 0);

  const monthlyExpenseEstimate = profile.monthlyExpenses > 0 ? profile.monthlyExpenses : (profile.monthlyBudget || 25000);
  const emergencyFundRunwayMonths =
    monthlyExpenseEstimate > 0 ? Math.round((liquidCash / monthlyExpenseEstimate) * 10) / 10 : 0;

  return {
    totalAssets,
    totalLiabilities,
    netWorth,
    liquidCash,
    investmentAssets: totalInvestmentsValue,
    emergencyFundRunwayMonths,
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 8. Financial Goals Engine
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getGoalsV2(): Promise<FinancialGoal[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_goals_v2 ORDER BY is_completed ASC, target_date ASC'
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      targetAmount: Number(r.target_amount),
      currentSaved: Number(r.current_amount || 0),
      targetDate: r.target_date,
      category: (r.category as FinancialGoalCategory) || 'other',
      priority: (r.priority as 'high' | 'medium' | 'low') || 'medium',
      monthlyAllocation: Number(r.monthly_allocation || 0),
      isShared: r.is_shared === 1,
      createdAt: r.created_at,
      updatedAt: r.created_at,
    }));
  } catch (err) {
    console.warn('[FinanceService] Error fetching goals:', err);
    return [];
  }
}

export async function saveGoalV2(goal: Partial<FinancialGoal>): Promise<FinancialGoal> {
  const db = await getDatabase();
  const id = goal.id || generateUuid('goal');
  const now = new Date().toISOString();
  const name = goal.name || 'New Financial Goal';
  const targetAmount = Number(goal.targetAmount) || 100000;
  const currentAmount = Number(goal.currentSaved) || 0;
  const targetDate = goal.targetDate || now.split('T')[0];
  const category: FinancialGoalCategory = goal.category || 'other';
  const priority = goal.priority || 'medium';
  const monthlyAllocation = Number(goal.monthlyAllocation || 0);
  const isShared = goal.isShared ? 1 : 0;
  const isCompleted = currentAmount >= targetAmount ? 1 : 0;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_goals_v2 (
         id, name, target_amount, current_amount, target_date, category, priority,
         monthly_allocation, is_shared, icon, color, is_completed, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'flag', '#00E699', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         target_amount = excluded.target_amount,
         current_amount = excluded.current_amount,
         target_date = excluded.target_date,
         category = excluded.category,
         priority = excluded.priority,
         monthly_allocation = excluded.monthly_allocation,
         is_shared = excluded.is_shared,
         is_completed = excluded.is_completed`,
      id,
      name,
      targetAmount,
      currentAmount,
      targetDate,
      category,
      priority,
      monthlyAllocation,
      isShared,
      isCompleted,
      goal.createdAt || now
    );

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_goal', ?, 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id, name, targetAmount, currentAmount, targetDate, category, isCompleted }),
      now
    );
  });

  return {
    id,
    name,
    targetAmount,
    currentSaved: currentAmount,
    targetDate,
    category,
    priority,
    createdAt: goal.createdAt || now,
    updatedAt: now,
  };
}

export async function deleteGoalV2(id: string): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_goals_v2 WHERE id = ?', id);
    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_goal', ?, 'DELETE', ?, ?, 'pending')`,
      generateUuid('outbox'),
      id,
      JSON.stringify({ id }),
      now
    );
  });
  return true;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 9. Financial Profile V2 (Currency, Emergency Target, FIRE Config)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getProfileV2(): Promise<FinancialProfile> {
  const db = await getDatabase();
  try {
    const row = await db.getFirstAsync<any>('SELECT * FROM finance_profile_v2 LIMIT 1');
    // Derive emergencyFundCurrent from actual liquid assets instead of hardcoded 50000
    let liquidTotal = 0;
    try {
      const nwRows = await db.getAllAsync<any>(
        "SELECT amount, category FROM finance_networth_items_v2 WHERE item_type = 'asset'"
      );
      liquidTotal = nwRows
        .filter((r) => /cash|bank|saving|liquid|fd/i.test(String(r.category || '')))
        .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    } catch {
      liquidTotal = 0;
    }

    if (!row) {
      return {
        id: 'current',
        currency: '₹',
        monthlyBudget: 25000,
        savingsGoal: 10000,
        emergencyFundCurrent: liquidTotal,
        emergencyFundTarget: 150000,
        monthlyExpenses: 25000,
        fireTarget: 15000000,
        fireAgeTarget: 45,
        categoryBudgets: {},
        budgetCycleStartDay: 1,
        rolloverEnabled: false,
        dailyLimit: 330,
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      id: 'current',
      currency: row.currency_symbol || '₹',
      monthlyBudget: Number(row.monthly_budget || 25000),
      savingsGoal: Number(row.monthly_savings_goal || 10000),
      emergencyFundCurrent: liquidTotal,
      emergencyFundTarget: Number(row.emergency_fund_target || 150000),
      monthlyExpenses: Number(row.monthly_budget || 25000),
      fireTarget: Number(row.fire_annual_expense || 600000) * 25,
      fireAgeTarget: 45,
      categoryBudgets: {},
      budgetCycleStartDay: Number(row.budget_cycle_start_day || 1),
      rolloverEnabled: row.rollover_enabled === 1,
      dailyLimit: Number(row.daily_limit || 330),
      budgetPeriod: (row.budget_period as 'monthly' | 'weekly' | 'custom') || 'monthly',
      budgetMode: (row.budget_mode as 'standard' | 'zero_based' | 'envelope') || 'standard',
      householdBudget: Number(row.household_budget || 0),
      isIrregularIncome: row.is_irregular_income === 1,
      updatedAt: row.updated_at,
    };
  } catch (err) {
    console.warn('[FinanceService] Error fetching profile:', err);
    return {
      id: 'current',
      currency: '₹',
      monthlyBudget: 25000,
      savingsGoal: 10000,
      emergencyFundCurrent: 0,
      emergencyFundTarget: 150000,
      monthlyExpenses: 25000,
      fireTarget: 15000000,
      fireAgeTarget: 45,
      categoryBudgets: {},
      budgetCycleStartDay: 1,
      rolloverEnabled: false,
      dailyLimit: 330,
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function saveProfileV2(p: Partial<FinancialProfile>): Promise<FinancialProfile> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const current = await getProfileV2();
  const updated: FinancialProfile = {
    ...current,
    ...p,
  };

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO finance_profile_v2 (
         id, currency_symbol, monthly_budget, emergency_fund_target, monthly_savings_goal,
         desired_emergency_months, fire_annual_expense, fire_swr_percent,
         budget_cycle_start_day, rollover_enabled, daily_limit,
         budget_period, budget_mode, household_budget, is_irregular_income, updated_at
       ) VALUES ('current', ?, ?, ?, ?, 6, ?, 4.0, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         currency_symbol = excluded.currency_symbol,
         monthly_budget = excluded.monthly_budget,
         emergency_fund_target = excluded.emergency_fund_target,
         monthly_savings_goal = excluded.monthly_savings_goal,
         fire_annual_expense = excluded.fire_annual_expense,
         budget_cycle_start_day = excluded.budget_cycle_start_day,
         rollover_enabled = excluded.rollover_enabled,
         daily_limit = excluded.daily_limit,
         budget_period = excluded.budget_period,
         budget_mode = excluded.budget_mode,
         household_budget = excluded.household_budget,
         is_irregular_income = excluded.is_irregular_income,
         updated_at = excluded.updated_at`,
      updated.currency,
      updated.monthlyBudget,
      updated.emergencyFundTarget,
      updated.savingsGoal,
      Math.round(updated.fireTarget / 25),
      updated.budgetCycleStartDay ?? 1,
      updated.rolloverEnabled ? 1 : 0,
      updated.dailyLimit ?? 330,
      updated.budgetPeriod || 'monthly',
      updated.budgetMode || 'standard',
      updated.householdBudget ?? 0,
      updated.isIrregularIncome ? 1 : 0,
      now
    );

    // Legacy mirror
    try {
      await db.runAsync(
        `INSERT INTO finance_profile (id, currency, monthly_budget, savings_goal, updated_at)
         VALUES ('default_profile', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET currency = excluded.currency, monthly_budget = excluded.monthly_budget`,
        updated.currency,
        updated.monthlyBudget,
        updated.savingsGoal,
        now
      );
    } catch {
      // ignore
    }

    await db.runAsync(
      `INSERT INTO sync_outbox (outbox_id, entity_type, entity_id, action, payload_json, created_at, status)
       VALUES (?, 'finance_profile', 'current', 'UPSERT', ?, ?, 'pending')`,
      generateUuid('outbox'),
      JSON.stringify(updated),
      now
    );
  });

  try {
    const { unifiedGamificationEngine } = await import('../gamification/unified-gamification-engine');
    await unifiedGamificationEngine.awardDomainMastery('finance', 30, 20, {
      id: 'badge_budget_architect',
      title: 'Budget Architect',
      description: 'Configured your monthly financial guardrails.',
      icon: 'shield-account',
    });
  } catch {
    // ignore
  }

  return updated;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 10. Deep Analytics & Insights Engines
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getSpendingByPersona(
  timeRange: '7d' | '30d' | '90d' | '1y' | 'all' = '30d'
): Promise<{ persona: FamilyMember; amount: number; percentage: number; count: number }[]> {
  const transactions = await getTransactionsV2({ type: 'expense', timeRange });
  const members = await getFamilyMembers();
  const memberMap = new Map<string, FamilyMember>();
  members.forEach((m) => {
    memberMap.set(m.id, m);
    memberMap.set(m.name.toLowerCase(), m);
  });

  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const t of transactions) {
    const key = t.spentOn || 'personal';
    const cur = totals.get(key) || { amount: 0, count: 0 };
    cur.amount += t.amount;
    cur.count += 1;
    totals.set(key, cur);
    grandTotal += t.amount;
  }

  const results = Array.from(totals.entries()).map(([key, data]) => {
    const persona =
      memberMap.get(key) ||
      memberMap.get(key.toLowerCase()) || {
        id: key,
        name: key.charAt(0).toUpperCase() + key.slice(1),
        relationship: 'other' as const,
        avatarEmoji: 'ðŸ‘¤',
        color: '#38BDF8',
      };
    return {
      persona,
      amount: data.amount,
      percentage: grandTotal > 0 ? Math.round((data.amount / grandTotal) * 1000) / 10 : 0,
      count: data.count,
    };
  });

  return results.sort((a, b) => b.amount - a.amount);
}

export async function getSpendingByGroup(
  timeRange: '7d' | '30d' | '90d' | '1y' | 'all' = '30d'
): Promise<{ group: MajorCategoryGroup; label: string; icon: string; color: string; amount: number; percentage: number }[]> {
  const transactions = await getTransactionsV2({ type: 'expense', timeRange });
  const groupMeta: Record<MajorCategoryGroup, { label: string; icon: string; color: string }> = {
    personal: { label: 'Personal', icon: 'ðŸ‘¤', color: '#38BDF8' },
    office: { label: 'Office / Work', icon: 'ðŸ’¼', color: '#A855F7' },
    parents: { label: 'Parents / Elders', icon: 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘§', color: '#F43F5E' },
    household: { label: 'Household', icon: 'ðŸ ', color: '#F59E0B' },
    investments: { label: 'Investments', icon: 'ðŸ“ˆ', color: '#10B981' },
    other: { label: 'Other', icon: 'ðŸ“Œ', color: '#64748B' },
  };

  const totals: Record<MajorCategoryGroup, number> = {
    personal: 0,
    office: 0,
    parents: 0,
    household: 0,
    investments: 0,
    other: 0,
  };

  let grandTotal = 0;

  for (const t of transactions) {
    const grp = t.categoryGroup || 'other';
    totals[grp] = (totals[grp] || 0) + t.amount;
    grandTotal += t.amount;
  }

  return (Object.keys(totals) as MajorCategoryGroup[])
    .filter((g) => totals[g] > 0)
    .map((g) => ({
      group: g,
      label: groupMeta[g].label,
      icon: groupMeta[g].icon,
      color: groupMeta[g].color,
      amount: totals[g],
      percentage: grandTotal > 0 ? Math.round((totals[g] / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export async function getDailyCashflowTrend(
  timeRange: '7d' | '30d' | '90d' | '1y' = '30d'
): Promise<{ date: string; displayDate: string; income: number; expense: number; net: number }[]> {
  const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : 365;
  const transactions = await getTransactionsV2({ timeRange });

  const map = new Map<string, { income: number; expense: number }>();
  const today = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    map.set(key, { income: 0, expense: 0 });
  }

  for (const t of transactions) {
    if (map.has(t.date)) {
      const cur = map.get(t.date)!;
      if (t.type === 'income') {
        cur.income += t.amount;
      } else if (t.type === 'expense') {
        cur.expense += t.amount;
      }
    }
  }

  return Array.from(map.entries()).map(([date, data]) => {
    const parts = date.split('-');
    const displayDate = `${parts[1]}/${parts[2]}`;
    return {
      date,
      displayDate,
      income: data.income,
      expense: data.expense,
      net: data.income - data.expense,
    };
  });
}

export async function getRule50_30_20Breakdown(): Promise<{
  needs: number;
  wants: number;
  savings: number;
  totalSpent: number;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  targetNeedsPct: number;
  targetWantsPct: number;
  targetSavingsPct: number;
}> {
  const transactions = await getTransactionsV2({ timeRange: '30d' });
  let needs = 0;
  let wants = 0;
  let savings = 0;

  for (const t of transactions) {
    if (t.isSelfTransfer || t.type === 'transfer') continue;
    if (t.type === 'expense') {
      const g = t.categoryGroup;
      if (g === 'household' || g === 'parents') {
        needs += t.amount;
      } else if (g === 'personal' || g === 'office' || g === 'other') {
        wants += t.amount;
      } else if (g === 'investments') {
        savings += t.amount;
      }
    }
  }

  const investments = await getInvestmentsV2();
  const monthlySIP = investments.reduce((sum, inv) => sum + (inv.sipAmount || 0), 0);
  savings += monthlySIP;

  const total = needs + wants + savings;

  return {
    needs,
    wants,
    savings,
    totalSpent: total,
    needsPct: total > 0 ? Math.round((needs / total) * 100) : 0,
    wantsPct: total > 0 ? Math.round((wants / total) * 100) : 0,
    savingsPct: total > 0 ? Math.round((savings / total) * 100) : 0,
    targetNeedsPct: 50,
    targetWantsPct: 30,
    targetSavingsPct: 20,
  };
}

export async function getBurnRateSummary(
  timeRange: '7d' | '30d' | '90d' | '1y' = '30d'
): Promise<{
  dailyBurn: number;
  projectedMonthlyExpense: number;
  highestExpense: { title: string; amount: number; category: string } | null;
  totalSpent: number;
  totalIncome: number;
  netSavingsRate: number;
}> {
  const transactions = await getTransactionsV2({ timeRange });
  const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : 365;

  let totalSpent = 0;
  let totalIncome = 0;
  let highestExpense: { title: string; amount: number; category: string } | null = null;

  for (const t of transactions) {
    if (t.isSelfTransfer || t.type === 'transfer') continue;
    if (t.type === 'expense') {
      totalSpent += t.amount;
      if (!highestExpense || t.amount > highestExpense.amount) {
        highestExpense = {
          title: t.description || t.category,
          amount: t.amount,
          category: t.category,
        };
      }
    } else if (t.type === 'income') {
      totalIncome += t.amount;
    }
  }

  const dailyBurn = Math.round(totalSpent / Math.max(1, days));
  const projectedMonthlyExpense = dailyBurn * 30;
  const netSavingsRate =
    totalIncome > 0 ? Math.round(((totalIncome - totalSpent) / totalIncome) * 1000) / 10 : 0;

  return {
    dailyBurn,
    projectedMonthlyExpense,
    highestExpense,
    totalSpent,
    totalIncome,
    netSavingsRate,
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Legacy Compatibility Bridge (Preserving v1 Signatures)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getTransactions(filter?: {
  type?: 'income' | 'expense';
  category?: string;
  month?: string;
  limit?: number;
}): Promise<FinanceTransaction[]> {
  return getTransactionsV2(filter as any);
}

export async function saveTransaction(t: Partial<FinanceTransaction>): Promise<FinanceTransaction> {
  return saveTransactionV2(t);
}

export async function deleteTransaction(id: string): Promise<boolean> {
  return deleteTransactionV2(id);
}

export async function getSalaries(): Promise<FinanceSalary[]> {
  const v2 = await getSalariesV2();
  return v2.map((s) => ({
    id: s.id,
    source: s.memberName,
    monthlyAmount: s.inHandSalary,
    payDate: s.payDate,
    isActive: true,
    createdAt: s.updatedAt,
    updatedAt: s.updatedAt,
  }));
}

export async function saveSalary(salary: Partial<FinanceSalary>): Promise<FinanceSalary> {
  const v2 = await saveSalaryV2({
    id: salary.id,
    memberName: salary.source || 'Primary Earner',
    monthlyGross: salary.monthlyAmount || 50000,
    inHandSalary: salary.monthlyAmount || 50000,
    payDate: salary.payDate || 1,
  });
  return {
    id: v2.id,
    source: v2.memberName,
    monthlyAmount: v2.inHandSalary,
    payDate: v2.payDate,
    isActive: true,
    createdAt: v2.updatedAt,
    updatedAt: v2.updatedAt,
  };
}

export async function deleteSalary(id: string): Promise<boolean> {
  return deleteSalaryV2(id);
}

export async function getEmis(): Promise<FinanceEmi[]> {
  const v2 = await getEmisV2();
  return v2.map((e) => ({
    id: e.id,
    name: e.loanName,
    monthlyAmount: e.emiAmount,
    totalAmount: e.principalAmount,
    remainingAmount: e.outstandingPrincipal,
    dueDay: e.dueDayOfMonth,
    interestRate: e.interestRate,
    createdAt: e.createdAt,
    updatedAt: e.createdAt,
  }));
}

export async function saveEmi(emi: Partial<FinanceEmi>): Promise<FinanceEmi> {
  const v2 = await saveEmiV2({
    id: emi.id,
    loanName: emi.name || 'Personal Loan',
    principalAmount: emi.totalAmount || 100000,
    outstandingPrincipal: emi.remainingAmount ?? (emi.totalAmount || 100000),
    emiAmount: emi.monthlyAmount || 5000,
    interestRate: emi.interestRate || 10.5,
    dueDayOfMonth: emi.dueDay || 5,
  });
  return {
    id: v2.id,
    name: v2.loanName,
    monthlyAmount: v2.emiAmount,
    totalAmount: v2.principalAmount,
    remainingAmount: v2.outstandingPrincipal,
    dueDay: v2.dueDayOfMonth,
    interestRate: v2.interestRate,
    createdAt: v2.createdAt,
    updatedAt: v2.createdAt,
  };
}

export async function deleteEmi(id: string): Promise<boolean> {
  return deleteEmiV2(id);
}

export async function getInvestments(): Promise<FinanceInvestment[]> {
  const v2 = await getInvestmentsV2();
  return v2.map((i) => ({
    id: i.id,
    name: i.name,
    type: i.type,
    investedAmount: i.investedAmount,
    currentValue: i.currentValue,
    returnsPercent: i.returnsPercent,
    createdAt: i.updatedAt,
    updatedAt: i.updatedAt,
  }));
}

export async function saveInvestment(inv: Partial<FinanceInvestment>): Promise<FinanceInvestment> {
  const v2 = await saveInvestmentV2({
    id: inv.id,
    name: inv.name || 'Investment',
    type: (inv.type as InvestmentType) || 'mutual_funds',
    investedAmount: inv.investedAmount || 10000,
    currentValue: inv.currentValue || 10000,
  });
  return {
    id: v2.id,
    name: v2.name,
    type: v2.type,
    investedAmount: v2.investedAmount,
    currentValue: v2.currentValue,
    returnsPercent: v2.returnsPercent,
    createdAt: v2.updatedAt,
    updatedAt: v2.updatedAt,
  };
}

export async function deleteInvestment(id: string): Promise<boolean> {
  return deleteInvestmentV2(id);
}

export async function getNetWorthItems(): Promise<FinanceNetWorthItem[]> {
  const { assets, liabilities } = await getNetWorthItemsV2();
  const res: FinanceNetWorthItem[] = [];
  assets.forEach((a) =>
    res.push({
      id: a.id,
      title: a.name,
      type: 'asset',
      value: a.value,
      category: a.category,
      createdAt: a.updatedAt,
      updatedAt: a.updatedAt,
    })
  );
  liabilities.forEach((l) =>
    res.push({
      id: l.id,
      title: l.name,
      type: 'liability',
      value: l.totalOutstanding,
      category: l.category,
      createdAt: l.updatedAt,
      updatedAt: l.updatedAt,
    })
  );
  return res;
}

export async function saveNetWorthItem(
  item: Partial<FinanceNetWorthItem>
): Promise<FinanceNetWorthItem> {
  const id = item.id || generateUuid('nw');
  const type = item.type || 'asset';
  await saveNetWorthItemV2(
    {
      id,
      name: item.title || 'Item',
      category: (item.category as any) || (type === 'asset' ? 'bank_cash' : 'personal_loan'),
      value: item.value || 0,
      totalOutstanding: item.value || 0,
    },
    type
  );
  return {
    id,
    title: item.title || 'Item',
    type,
    value: item.value || 0,
    category: item.category || 'bank_cash',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function deleteNetWorthItem(id: string): Promise<boolean> {
  return deleteNetWorthItemV2(id);
}

export async function getNetWorthSummary(): Promise<{
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}> {
  const summary = await getNetWorthSummaryV2();
  return {
    totalAssets: summary.totalAssets,
    totalLiabilities: summary.totalLiabilities,
    netWorth: summary.netWorth,
  };
}

export async function getFinanceProfile(): Promise<FinanceProfileLegacy> {
  const v2 = await getProfileV2();
  return {
    id: 'current',
    currency: v2.currency,
    monthlyBudget: v2.monthlyBudget,
    savingsGoal: v2.savingsGoal,
    updatedAt: new Date().toISOString(),
  };
}

export async function saveFinanceProfile(profile: Partial<FinanceProfileLegacy>): Promise<FinanceProfileLegacy> {
  const v2 = await saveProfileV2({
    currency: profile.currency,
    monthlyBudget: profile.monthlyBudget,
    savingsGoal: profile.savingsGoal,
  });
  return {
    id: 'current',
    currency: v2.currency,
    monthlyBudget: v2.monthlyBudget,
    savingsGoal: v2.savingsGoal,
    updatedAt: new Date().toISOString(),
  };
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 10. Accounts, Credit Cards & Self-Transfers (Phase 2)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getAccounts(): Promise<import('./finance-types').FinanceAccount[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>('SELECT * FROM finance_accounts ORDER BY updated_at DESC');
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      institution: r.institution || undefined,
      last4: r.last4 || undefined,
      currentBalance: Number(r.current_balance || 0),
      creditLimit: r.credit_limit !== null && r.credit_limit !== undefined ? Number(r.credit_limit) : undefined,
      billingDay: r.billing_day !== null && r.billing_day !== undefined ? Number(r.billing_day) : undefined,
      dueDay: r.due_day !== null && r.due_day !== undefined ? Number(r.due_day) : undefined,
      apr: r.apr !== null && r.apr !== undefined ? Number(r.apr) : undefined,
      minDue: r.min_due !== null && r.min_due !== undefined ? Number(r.min_due) : undefined,
      lateFee: r.late_fee !== null && r.late_fee !== undefined ? Number(r.late_fee) : undefined,
      isPrivate: r.is_private === 1,
      ownerMemberId: r.owner_member_id || undefined,
      includeInNetworth: r.include_in_networth === 1,
      attachmentUri: r.attachment_uri || undefined,
      coverageAmount: r.coverage_amount !== null && r.coverage_amount !== undefined ? Number(r.coverage_amount) : undefined,
      policyNumber: r.policy_number || undefined,
      nominee: r.nominee || undefined,
      updatedAt: r.updated_at,
    }));
  } catch (err) {
    console.warn('[FinanceService] Error fetching accounts:', err);
    return [];
  }
}

export async function saveAccount(
  acc: Partial<import('./finance-types').FinanceAccount>
): Promise<import('./finance-types').FinanceAccount> {
  const db = await getDatabase();
  const id = acc.id || generateUuid('acc');
  const now = new Date().toISOString();
  const item: import('./finance-types').FinanceAccount = {
    id,
    name: acc.name || 'Primary Account',
    type: acc.type || 'bank',
    institution: acc.institution,
    last4: acc.last4,
    currentBalance: Number(acc.currentBalance || 0),
    creditLimit: acc.creditLimit !== undefined ? Number(acc.creditLimit) : undefined,
    billingDay: acc.billingDay !== undefined ? Number(acc.billingDay) : undefined,
    dueDay: acc.dueDay !== undefined ? Number(acc.dueDay) : undefined,
    apr: acc.apr !== undefined ? Number(acc.apr) : undefined,
    minDue: acc.minDue !== undefined ? Number(acc.minDue) : undefined,
    lateFee: acc.lateFee !== undefined ? Number(acc.lateFee) : undefined,
    isPrivate: acc.isPrivate ?? false,
    ownerMemberId: acc.ownerMemberId,
    includeInNetworth: acc.includeInNetworth ?? true,
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO finance_accounts (
       id, name, type, institution, last4, current_balance, credit_limit,
       billing_day, due_day, apr, min_due, late_fee, is_private, owner_member_id,
       include_in_networth, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       type = excluded.type,
       institution = excluded.institution,
       last4 = excluded.last4,
       current_balance = excluded.current_balance,
       credit_limit = excluded.credit_limit,
       billing_day = excluded.billing_day,
       due_day = excluded.due_day,
       apr = excluded.apr,
       min_due = excluded.min_due,
       late_fee = excluded.late_fee,
       is_private = excluded.is_private,
       owner_member_id = excluded.owner_member_id,
       include_in_networth = excluded.include_in_networth,
       updated_at = excluded.updated_at`,
    item.id,
    item.name,
    item.type,
    item.institution || null,
    item.last4 || null,
    item.currentBalance,
    item.creditLimit ?? null,
    item.billingDay ?? null,
    item.dueDay ?? null,
    item.apr ?? 0,
    item.minDue ?? 0,
    item.lateFee ?? 0,
    item.isPrivate ? 1 : 0,
    item.ownerMemberId || null,
    item.includeInNetworth ? 1 : 0,
    now
  );
  return item;
}

export async function deleteAccount(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_accounts WHERE id = ?', id);
}

export async function recordSelfTransfer(params: {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  description?: string;
  date?: string;
}): Promise<void> {
  const db = await getDatabase();
  const amt = Math.max(0, Number(params.amount) || 0);
  if (amt <= 0) return;
  const now = new Date().toISOString();
  const accounts = await getAccounts();
  const fromAcc = accounts.find((a) => a.id === params.fromAccountId);
  const toAcc = accounts.find((a) => a.id === params.toAccountId);

  await db.withTransactionAsync(async () => {
    if (fromAcc) {
      await db.runAsync(
        'UPDATE finance_accounts SET current_balance = current_balance - ?, updated_at = ? WHERE id = ?',
        amt,
        now,
        fromAcc.id
      );
    }
    if (toAcc) {
      const delta = toAcc.type === 'credit_card' ? -amt : amt;
      await db.runAsync(
        'UPDATE finance_accounts SET current_balance = current_balance + ?, updated_at = ? WHERE id = ?',
        delta,
        now,
        toAcc.id
      );
    }
  });

  await saveTransactionV2({
    amount: amt,
    type: 'transfer',
    category: 'Other',
    categoryGroup: 'other',
    paymentMethod: toAcc?.type === 'credit_card' ? 'credit_card' : 'net_banking',
    date: params.date || now.split('T')[0],
    description:
      params.description ||
      `Self-Transfer: ${fromAcc?.name || 'Bank'} â†’ ${toAcc?.name || 'Account'}`,
    accountId: fromAcc?.id,
    isSelfTransfer: true,
  });
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 11. Group Bill Splitting (Splitwise-Lite â€” Phase 4)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getSplits(onlyUnsettled = false): Promise<import('./finance-types').FinanceSplit[]> {
  const db = await getDatabase();
  try {
    const query = onlyUnsettled
      ? 'SELECT * FROM finance_splits WHERE is_settled = 0 ORDER BY created_at DESC'
      : 'SELECT * FROM finance_splits ORDER BY created_at DESC';
    const rows = await db.getAllAsync<any>(query);
    return rows.map((r) => ({
      id: r.id,
      transactionId: r.transaction_id,
      memberId: r.member_id,
      memberName: r.member_name,
      shareAmount: Number(r.share_amount || 0),
      paidByMemberId: r.paid_by_member_id || 'personal',
      isSettled: r.is_settled === 1,
      settledAt: r.settled_at || undefined,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function saveSplitsForTransaction(
  transactionId: string,
  shares: { memberId: string; memberName: string; shareAmount: number; paidByMemberId?: string }[]
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM finance_splits WHERE transaction_id = ?', transactionId);
    for (const s of shares) {
      if (s.shareAmount <= 0) continue;
      await db.runAsync(
        `INSERT INTO finance_splits (id, transaction_id, member_id, member_name, share_amount, paid_by_member_id, is_settled, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        generateUuid('split'),
        transactionId,
        s.memberId,
        s.memberName,
        s.shareAmount,
        s.paidByMemberId || 'personal',
        now
      );
    }
  });
}

export async function settleSplit(splitId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE finance_splits SET is_settled = 1, settled_at = ? WHERE id = ?',
    new Date().toISOString(),
    splitId
  );
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// 12. Subscriptions, Spend Anomalies & CSV Export (Phases 3 & 4)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function detectRecurringBills(): Promise<import('./finance-types').RecurringBill[]> {
  const txs = await getTransactionsV2({ type: 'expense', timeRange: '1y', limit: 500 });
  const groups = new Map<string, FinanceTransaction[]>();

  for (const t of txs) {
    if (t.isSelfTransfer) continue;
    const key = (t.merchantName || t.description || t.category).trim().toLowerCase();
    if (!key) continue;
    const arr = groups.get(key) || [];
    arr.push(t);
    groups.set(key, arr);
  }

  const results: import('./finance-types').RecurringBill[] = [];
  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];
    const prev = sorted[sorted.length - 2];
    const diffDays = Math.round(
      (new Date(latest.date).getTime() - new Date(prev.date).getTime()) / (1000 * 60 * 60 * 24)
    );
    const amountClose = Math.abs(latest.amount - prev.amount) <= Math.max(20, latest.amount * 0.12);
    if (amountClose && diffDays >= 20 && diffDays <= 380) {
      const cadence = diffDays >= 330 ? 365 : 30;
      const nextDate = new Date(new Date(latest.date).getTime() + cadence * 86400_000)
        .toISOString()
        .split('T')[0];
      results.push({
        id: `rec_${key}`,
        merchant: latest.merchantName || latest.description || latest.category,
        category: latest.category,
        amount: latest.amount,
        cadenceDays: cadence,
        nextDueDate: nextDate,
        lastPaidDate: latest.date,
        occurrences: sorted.length,
      });
    }
  }
  return results.sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
}

export async function getSpendAnomalies(): Promise<
  { category: string; currentWeek: number; baselineWeekly: number; ratio: number }[]
> {
  const txs = await getTransactionsV2({ type: 'expense', timeRange: '90d', limit: 500 });
  const now = Date.now();
  const weekMs = 7 * 86400_000;
  const currentMap = new Map<string, number>();
  const priorMap = new Map<string, number>();

  for (const t of txs) {
    if (t.isSelfTransfer) continue;
    const ageMs = now - new Date(t.date).getTime();
    if (ageMs <= weekMs) {
      currentMap.set(t.category, (currentMap.get(t.category) || 0) + t.amount);
    } else if (ageMs <= 90 * 86400_000) {
      priorMap.set(t.category, (priorMap.get(t.category) || 0) + t.amount);
    }
  }

  const anomalies: { category: string; currentWeek: number; baselineWeekly: number; ratio: number }[] = [];
  for (const [cat, cur] of currentMap.entries()) {
    const priorTotal = priorMap.get(cat) || 0;
    const baselineWeekly = priorTotal / 11.8;
    if (baselineWeekly > 100 && cur >= baselineWeekly * 1.5) {
      anomalies.push({
        category: cat,
        currentWeek: Math.round(cur),
        baselineWeekly: Math.round(baselineWeekly),
        ratio: Math.round((cur / baselineWeekly) * 10) / 10,
      });
    }
  }
  return anomalies.sort((a, b) => b.ratio - a.ratio);
}

export function generateTransactionsCsv(transactions: FinanceTransaction[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = [
    'Date',
    'Type',
    'Category',
    'Group',
    'Merchant',
    'Description',
    'Amount',
    'PaymentMethod',
    'UTR',
    'SelfTransfer',
  ].join(',');
  const rows = transactions.map((t) =>
    [
      esc(t.date),
      esc(t.type),
      esc(t.category),
      esc(t.categoryGroup || ''),
      esc(t.merchantName || ''),
      esc(t.description || ''),
      t.amount,
      esc(t.paymentMethod || ''),
      esc(t.utrRef || ''),
      t.isSelfTransfer ? 'YES' : 'NO',
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

// ─────────────────────────────────────────────────────────────
// 13. Daily Spend Limit, Goal Contributions & Bill Reminders
// ─────────────────────────────────────────────────────────────

export async function getDailyLimitStatus(): Promise<import('./finance-types').DailyLimitStatus> {
  const [profile, txs] = await Promise.all([
    getProfileV2(),
    getTransactionsV2({ type: 'expense', timeRange: '30d', limit: 500 }),
  ]);
  const dailyLimit = Math.max(1, Number(profile.dailyLimit || 330));
  const todayStr = new Date().toISOString().split('T')[0];

  const dayTotals = new Map<string, number>();
  for (const t of txs) {
    if (t.isSelfTransfer || t.type !== 'expense') continue;
    dayTotals.set(t.date, (dayTotals.get(t.date) || 0) + t.amount);
  }

  const todaySpent = Math.round(dayTotals.get(todayStr) || 0);
  const remainingToday = Math.round(dailyLimit - todaySpent);
  const isOverLimit = todaySpent > dailyLimit;
  const percentUsed = Math.min(100, Math.round((todaySpent / dailyLimit) * 100));

  let streak = 0;
  if (dayTotals.size > 0) {
    const earliestDate = Array.from(dayTotals.keys()).sort()[0];
    streak = todaySpent <= dailyLimit ? 1 : 0;
    if (streak > 0) {
      for (let i = 1; i <= 30; i++) {
        const d = new Date(Date.now() - i * 86400_000).toISOString().split('T')[0];
        if (d < earliestDate) break;
        const spent = dayTotals.get(d) || 0;
        if (spent <= dailyLimit) {
          streak++;
        } else {
          break;
        }
      }
    }
  }

  return {
    todaySpent,
    dailyLimit,
    remainingToday,
    isOverLimit,
    percentUsed,
    underLimitStreakDays: streak,
  };
}

export async function contributeToGoalV2(
  goalId: string,
  addAmount: number
): Promise<FinancialGoal | null> {
  const delta = Math.max(0, Number(addAmount) || 0);
  if (delta <= 0) return null;
  const goals = await getGoalsV2();
  const target = goals.find((g) => g.id === goalId);
  if (!target) return null;
  return saveGoalV2({
    ...target,
    currentSaved: target.currentSaved + delta,
  });
}

export async function getBillReminders(): Promise<import('./finance-types').BillReminder[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_bill_reminders ORDER BY due_day ASC'
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      amount: Number(r.amount || 0),
      dueDay: Number(r.due_day || 1),
      lastPaidMonth: r.last_paid_month || undefined,
      enabled: r.enabled === 1,
      subscriptionStatus: (r.status as 'active' | 'paused' | 'cancelled') || 'active',
      isTrial: r.is_trial === 1,
      trialEndDate: r.trial_end_date || undefined,
      priceHistory: r.price_history_json ? JSON.parse(r.price_history_json) : [],
      lastUsedDate: r.last_used_date || undefined,
      updatedAt: r.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function saveBillReminder(
  bill: Partial<import('./finance-types').BillReminder>
): Promise<import('./finance-types').BillReminder> {
  const db = await getDatabase();
  const id = bill.id || generateUuid('bill');
  const now = new Date().toISOString();
  const amt = Math.max(0, Number(bill.amount || 0));
  const prevHist = bill.priceHistory ? [...bill.priceHistory] : [];
  if (amt > 0 && prevHist[prevHist.length - 1] !== amt) prevHist.push(amt);
  const item: import('./finance-types').BillReminder = {
    id,
    name: bill.name || 'Monthly Bill',
    category: bill.category || 'utility',
    amount: amt,
    dueDay: Math.min(28, Math.max(1, Number(bill.dueDay || 1))),
    lastPaidMonth: bill.lastPaidMonth,
    enabled: bill.enabled ?? true,
    subscriptionStatus: bill.subscriptionStatus || 'active',
    isTrial: bill.isTrial ?? false,
    trialEndDate: bill.trialEndDate,
    priceHistory: prevHist.slice(-10),
    lastUsedDate: bill.lastUsedDate || now.substring(0, 10),
    updatedAt: now,
  };
  await db.runAsync(
    `INSERT INTO finance_bill_reminders (
       id, name, category, amount, due_day, last_paid_month, enabled, status, is_trial,
       trial_end_date, price_history_json, last_used_date, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       category = excluded.category,
       amount = excluded.amount,
       due_day = excluded.due_day,
       last_paid_month = COALESCE(excluded.last_paid_month, finance_bill_reminders.last_paid_month),
       enabled = excluded.enabled,
       status = excluded.status,
       is_trial = excluded.is_trial,
       trial_end_date = excluded.trial_end_date,
       price_history_json = excluded.price_history_json,
       last_used_date = excluded.last_used_date,
       updated_at = excluded.updated_at`,
    item.id,
    item.name,
    item.category,
    item.amount,
    item.dueDay,
    item.lastPaidMonth || null,
    item.enabled ? 1 : 0,
    item.subscriptionStatus || 'active',
    item.isTrial ? 1 : 0,
    item.trialEndDate || null,
    JSON.stringify(item.priceHistory || []),
    item.lastUsedDate || null,
    now
  );
  return item;
}

export async function markBillReminderPaid(id: string): Promise<void> {
  const db = await getDatabase();
  const monthKey = new Date().toISOString().slice(0, 7);
  await db.runAsync(
    'UPDATE finance_bill_reminders SET last_paid_month = ?, updated_at = ? WHERE id = ?',
    monthKey,
    new Date().toISOString(),
    id
  );
}

export async function deleteBillReminder(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_bill_reminders WHERE id = ?', id);
}

// ─────────────────────────────────────────────────────────────
// 14. Financial Health Score, P2P Loans, Vault & Privacy
// ─────────────────────────────────────────────────────────────

export async function getFinancialHealthScore(): Promise<import('./finance-types').FinancialHealthScore> {
  const [burn, daily, emiSafety, nw] = await Promise.all([
    getBurnRateSummary('30d'),
    getDailyLimitStatus(),
    getEMISafety(),
    getNetWorthSummaryV2(),
  ]);

  const savings = Math.min(25, Math.max(0, Math.round((burn.netSavingsRate / 25) * 25)));
  const budget = daily.isOverLimit
    ? 8
    : Math.min(25, Math.round(15 + Math.min(10, daily.underLimitStreakDays)));
  const debt =
    emiSafety.percentage <= 20
      ? 25
      : emiSafety.percentage <= 40
        ? 18
        : Math.max(4, Math.round(25 - (emiSafety.percentage - 40) * 0.5));
  const runway = Math.min(25, Math.round((nw.emergencyFundRunwayMonths / 6) * 25));

  const score = Math.min(100, Math.max(0, savings + budget + debt + runway));
  const grade =
    score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Needs Focus';

  return {
    score,
    grade,
    breakdown: { savings, budget, debt, runway },
  };
}

export async function getP2PLoans(): Promise<import('./finance-types').P2PLoanRecord[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_loans_p2p ORDER BY is_settled ASC, created_at DESC'
    );
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction === 'borrowed' ? 'borrowed' : 'lent',
      personName: r.person_name,
      amount: Number(r.amount || 0),
      paidAmount: Number(r.paid_amount || 0),
      dueDate: r.due_date || undefined,
      note: r.note || undefined,
      isSettled: r.is_settled === 1,
      createdAt: r.created_at,
      attachmentUri: r.attachment_uri || undefined,
      coverageAmount: r.coverage_amount !== null && r.coverage_amount !== undefined ? Number(r.coverage_amount) : undefined,
      policyNumber: r.policy_number || undefined,
      nominee: r.nominee || undefined,
      updatedAt: r.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function saveP2PLoan(
  loan: Partial<import('./finance-types').P2PLoanRecord>
): Promise<void> {
  const db = await getDatabase();
  const id = loan.id || generateUuid('p2p');
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_loans_p2p (id, direction, person_name, amount, paid_amount, due_date, note, is_settled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       direction = excluded.direction,
       person_name = excluded.person_name,
       amount = excluded.amount,
       paid_amount = excluded.paid_amount,
       due_date = excluded.due_date,
       note = excluded.note,
       is_settled = excluded.is_settled,
       updated_at = excluded.updated_at`,
    id,
    loan.direction || 'lent',
    loan.personName || 'Friend',
    Number(loan.amount || 0),
    Number(loan.paidAmount || 0),
    loan.dueDate || null,
    loan.note || null,
    loan.isSettled ? 1 : 0,
    loan.createdAt || now,
    now
  );
}

export async function settleP2PLoan(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE finance_loans_p2p SET is_settled = 1, paid_amount = amount, updated_at = ? WHERE id = ?',
    new Date().toISOString(),
    id
  );
}

export async function deleteP2PLoan(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_loans_p2p WHERE id = ?', id);
}

export async function getVaultItems(): Promise<import('./finance-types').FinanceVaultItem[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_vault_items ORDER BY updated_at DESC'
    );
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      providerOrSection: r.provider_or_section || undefined,
      amount: Number(r.amount || 0),
      renewalOrDate: r.renewal_or_date || undefined,
      notes: r.notes || undefined,
      attachmentUri: r.attachment_uri || undefined,
      coverageAmount: r.coverage_amount !== null && r.coverage_amount !== undefined ? Number(r.coverage_amount) : undefined,
      policyNumber: r.policy_number || undefined,
      nominee: r.nominee || undefined,
      updatedAt: r.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function saveVaultItem(
  item: Partial<import('./finance-types').FinanceVaultItem>
): Promise<void> {
  const db = await getDatabase();
  const id = item.id || generateUuid('vault');
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_vault_items (
       id, kind, title, provider_or_section, amount, renewal_or_date, notes,
       attachment_uri, coverage_amount, policy_number, nominee, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       kind = excluded.kind,
       title = excluded.title,
       provider_or_section = excluded.provider_or_section,
       amount = excluded.amount,
       renewal_or_date = excluded.renewal_or_date,
       notes = excluded.notes,
       attachment_uri = COALESCE(excluded.attachment_uri, finance_vault_items.attachment_uri),
       coverage_amount = COALESCE(excluded.coverage_amount, finance_vault_items.coverage_amount),
       policy_number = COALESCE(excluded.policy_number, finance_vault_items.policy_number),
       nominee = COALESCE(excluded.nominee, finance_vault_items.nominee),
       updated_at = excluded.updated_at`,
    id,
    item.kind || 'insurance',
    item.title || 'Policy / Document',
    item.providerOrSection || null,
    Number(item.amount || 0),
    item.renewalOrDate || null,
    item.notes || null,
    item.attachmentUri || null,
    item.coverageAmount ?? null,
    item.policyNumber || null,
    item.nominee || null,
    now
  );
}

export async function deleteVaultItem(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_vault_items WHERE id = ?', id);
}

export async function getCreditScores(): Promise<import('./finance-types').CreditScoreEntry[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_credit_scores ORDER BY recorded_date DESC LIMIT 12'
    );
    return rows.map((r) => ({
      id: r.id,
      score: Number(r.score || 750),
      provider: r.provider || 'CIBIL',
      recordedDate: r.recorded_date,
    }));
  } catch {
    return [];
  }
}

export async function saveCreditScore(score: number, provider = 'CIBIL'): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_credit_scores (id, score, provider, recorded_date, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    generateUuid('cibil'),
    Math.min(900, Math.max(300, Math.round(score))),
    provider,
    now.split('T')[0],
    now
  );
}

export async function deleteAllLocalFinanceData(): Promise<void> {
  const db = await getDatabase();
  const tables = [
    'finance_transactions_v2',
    'finance_transactions',
    'finance_accounts',
    'finance_splits',
    'finance_loans_p2p',
    'finance_bill_reminders',
    'finance_vault_items',
    'finance_credit_scores',
    'finance_goals_v2',
    'finance_emis_v2',
    'finance_emis',
    'finance_investments_v2',
    'finance_investments',
    'finance_networth_items_v2',
    'finance_networth',
    'finance_salaries_v2',
    'finance_salaries',
    'finance_ingestion_queue',
  ];
  await db.withTransactionAsync(async () => {
    for (const table of tables) {
      try {
        await db.execAsync(`DELETE FROM ${table}`);
      } catch {
        // ignore if table not present
      }
    }
  });
}

// ─────────────────────────────────────────────────────────────
// 15. Freelance Invoices, Travel Trips, Timeline & Tax Estimator
// ─────────────────────────────────────────────────────────────

export async function getFreelanceInvoices(): Promise<import('./finance-types').FreelanceInvoice[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_freelance_invoices ORDER BY created_at DESC'
    );
    return rows.map((r) => ({
      id: r.id,
      clientName: r.client_name,
      projectTitle: r.project_title,
      amount: Number(r.amount || 0),
      dueDate: r.due_date || undefined,
      status: (r.status as 'pending' | 'paid' | 'overdue') || 'pending',
      paidAt: r.paid_at || undefined,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function saveFreelanceInvoice(
  inv: Partial<import('./finance-types').FreelanceInvoice>
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_freelance_invoices (id, client_name, project_title, amount, due_date, status, paid_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       client_name = excluded.client_name,
       project_title = excluded.project_title,
       amount = excluded.amount,
       due_date = excluded.due_date,
       status = excluded.status,
       paid_at = excluded.paid_at`,
    inv.id || generateUuid('invf'),
    inv.clientName || 'Client',
    inv.projectTitle || 'Freelance Project',
    Number(inv.amount || 0),
    inv.dueDate || null,
    inv.status || 'pending',
    inv.paidAt || null,
    inv.createdAt || now
  );
}

export async function markFreelanceInvoicePaid(id: string): Promise<void> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<any>('SELECT * FROM finance_freelance_invoices WHERE id = ?', id);
  if (!row) return;
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE finance_freelance_invoices SET status = 'paid', paid_at = ? WHERE id = ?",
    now,
    id
  );
  await saveTransactionV2({
    amount: Number(row.amount || 0),
    type: 'income',
    category: 'Income',
    categoryGroup: 'office',
    workspace: 'business',
    paymentMethod: 'net_banking',
    date: now.split('T')[0],
    description: `Invoice Paid: ${row.client_name} (${row.project_title})`,
  });
}

export async function deleteFreelanceInvoice(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_freelance_invoices WHERE id = ?', id);
}

export async function getTrips(): Promise<import('./finance-types').FinanceTrip[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>('SELECT * FROM finance_trips ORDER BY created_at DESC');
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      destination: r.destination || undefined,
      startDate: r.start_date || undefined,
      endDate: r.end_date || undefined,
      budgetAmount: Number(r.budget_amount || 0),
      spentAmount: Number(r.spent_amount || 0),
      travelersCount: Number(r.travelers_count || 1),
      status: (r.status as 'active' | 'completed') || 'active',
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function saveTrip(trip: Partial<import('./finance-types').FinanceTrip>): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO finance_trips (id, name, destination, start_date, end_date, budget_amount, spent_amount, travelers_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       destination = excluded.destination,
       start_date = excluded.start_date,
       end_date = excluded.end_date,
       budget_amount = excluded.budget_amount,
       spent_amount = excluded.spent_amount,
       travelers_count = excluded.travelers_count,
       status = excluded.status`,
    trip.id || generateUuid('trip'),
    trip.name || 'Trip',
    trip.destination || null,
    trip.startDate || null,
    trip.endDate || null,
    Number(trip.budgetAmount || 0),
    Number(trip.spentAmount || 0),
    Math.max(1, Number(trip.travelersCount || 1)),
    trip.status || 'active',
    trip.createdAt || now
  );
}

export async function addTripExpense(tripId: string, amount: number, description: string): Promise<void> {
  const db = await getDatabase();
  const amt = Math.max(0, Number(amount) || 0);
  if (amt <= 0) return;
  await db.runAsync(
    'UPDATE finance_trips SET spent_amount = spent_amount + ? WHERE id = ?',
    amt,
    tripId
  );
  await saveTransactionV2({
    amount: amt,
    type: 'expense',
    category: 'Transportation',
    categoryGroup: 'personal',
    tripId,
    paymentMethod: 'upi',
    date: new Date().toISOString().split('T')[0],
    description: description || 'Trip Expense',
  });
}

export async function deleteTrip(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM finance_trips WHERE id = ?', id);
}

export async function recordMonthlyNetWorthSnapshot(): Promise<void> {
  const db = await getDatabase();
  const monthKey = new Date().toISOString().slice(0, 7);
  const [nw, health] = await Promise.all([getNetWorthSummaryV2(), getFinancialHealthScore()]);
  await db.runAsync(
    `INSERT INTO finance_networth_snapshots (month_key, total_assets, total_liabilities, net_worth, health_score, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(month_key) DO UPDATE SET
       total_assets = excluded.total_assets,
       total_liabilities = excluded.total_liabilities,
       net_worth = excluded.net_worth,
       health_score = excluded.health_score`,
    monthKey,
    nw.totalAssets,
    nw.totalLiabilities,
    nw.netWorth,
    health.score,
    new Date().toISOString()
  );
}

export async function getNetWorthTimeline(): Promise<import('./finance-types').NetWorthSnapshot[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>(
      'SELECT * FROM finance_networth_snapshots ORDER BY month_key ASC LIMIT 12'
    );
    return rows.map((r) => ({
      monthKey: r.month_key,
      totalAssets: Number(r.total_assets || 0),
      totalLiabilities: Number(r.total_liabilities || 0),
      netWorth: Number(r.net_worth || 0),
      healthScore: Number(r.health_score || 0),
    }));
  } catch {
    return [];
  }
}

export function estimateIndiaIncomeTax(params: {
  annualIncome: number;
  deductions80C: number;
  deductions80D: number;
  hraOrOtherExempt: number;
}): {
  newRegimeTax: number;
  oldRegimeTax: number;
  recommended: 'New Regime' | 'Old Regime';
  savings: number;
} {
  const income = Math.max(0, params.annualIncome);
  // New Regime (FY 25-26 slabs with ₹75k standard deduction)
  const newTaxable = Math.max(0, income - 75000);
  let newTax = 0;
  if (newTaxable > 1200000) {
    const slabs: [number, number, number][] = [
      [400000, 800000, 0.05],
      [800000, 1200000, 0.1],
      [1200000, 1600000, 0.15],
      [1600000, 2000000, 0.2],
      [2000000, 2400000, 0.25],
      [2400000, Infinity, 0.3],
    ];
    for (const [lo, hi, rate] of slabs) {
      if (newTaxable > lo) {
        newTax += (Math.min(newTaxable, hi) - lo) * rate;
      }
    }
  }
  const newRegimeTax = Math.round(newTax * 1.04);

  // Old Regime (₹50k std deduction + 80C capped at ₹1.5L + 80D + HRA)
  const capped80C = Math.min(150000, Math.max(0, params.deductions80C));
  const capped80D = Math.min(75000, Math.max(0, params.deductions80D));
  const oldTaxable = Math.max(
    0,
    income - 50000 - capped80C - capped80D - Math.max(0, params.hraOrOtherExempt)
  );
  let oldTax = 0;
  if (oldTaxable > 500000) {
    if (oldTaxable > 250000) oldTax += (Math.min(oldTaxable, 500000) - 250000) * 0.05;
    if (oldTaxable > 500000) oldTax += (Math.min(oldTaxable, 1000000) - 500000) * 0.2;
    if (oldTaxable > 1000000) oldTax += (oldTaxable - 1000000) * 0.3;
  }
  const oldRegimeTax = Math.round(oldTax * 1.04);

  return {
    newRegimeTax,
    oldRegimeTax,
    recommended: newRegimeTax <= oldRegimeTax ? 'New Regime' : 'Old Regime',
    savings: Math.abs(newRegimeTax - oldRegimeTax),
  };
}

// ---------------------------------------------------------------------------
// 16. Full A-I Parity Engines (Splits, Budget Intel, Forecasts, Reports)
// ---------------------------------------------------------------------------

export async function saveCategorySplitTransaction(
  baseTx: Partial<FinanceTransaction>,
  allocations: { category: string; amount: number; subcategory?: string }[]
): Promise<void> {
  const splitGroupId = generateUuid('sgrp');
  for (const alloc of allocations) {
    if (alloc.amount <= 0) continue;
    await saveTransactionV2({
      ...baseTx,
      id: undefined,
      amount: alloc.amount,
      category: alloc.category,
      subcategory: alloc.subcategory,
      splitGroupId,
      description: baseTx.description
        ? `${baseTx.description} (${alloc.category})`
        : `Split: ${alloc.category}`,
    });
  }
}

export async function checkManualDuplicate(
  amount: number,
  type: TransactionType,
  date: string,
  category: string
): Promise<FinanceTransaction | null> {
  const db = await getDatabase();
  try {
    const row = await db.getFirstAsync<any>(
      `SELECT * FROM finance_transactions_v2 WHERE amount = ? AND type = ? AND date = ? AND category = ? LIMIT 1`,
      amount,
      type,
      date,
      category
    );
    if (!row) return null;
    return {
      id: row.id,
      amount: Number(row.amount),
      type: row.type as TransactionType,
      category: row.category,
      date: row.date,
      tags: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export async function markTransactionAsRefund(txId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE finance_transactions_v2 SET is_refund = 1, type = 'income', updated_at = ? WHERE id = ?`,
    new Date().toISOString(),
    txId
  );
}

export async function getSpendingByMerchant(
  timeRange: '7d' | '30d' | '90d' | '1y' | 'all' = '30d'
): Promise<{ merchant: string; total: number; count: number }[]> {
  const txs = await getTransactionsV2({ type: 'expense', timeRange });
  const map = new Map<string, { total: number; count: number }>();
  for (const t of txs) {
    if (t.isSelfTransfer) continue;
    const key = (t.merchantName || t.description || t.category || 'Other').trim();
    const cur = map.get(key) || { total: 0, count: 0 };
    cur.total += t.amount;
    cur.count += 1;
    map.set(key, cur);
  }
  return Array.from(map.entries())
    .map(([merchant, v]) => ({ merchant, total: Math.round(v.total), count: v.count }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);
}

export async function getBudgetIntelligence(): Promise<{
  currentMonth: string;
  prevMonth: string;
  totalBudget: number;
  totalSpent: number;
  prevTotalSpent: number;
  rolloverAmount: number;
  zeroBasedUnallocated: number;
  categoryDeltas: { category: string; current: number; prev: number; limit: number; suggested: number }[];
}> {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const [cats, curTxs, prevTxs, prof, hh] = await Promise.all([
    getCategories(),
    getTransactionsV2({ type: 'expense', month: currentMonth }),
    getTransactionsV2({ type: 'expense', month: prevMonth }),
    getProfileV2(),
    getCombinedHouseholdIncome(),
  ]);

  const curByCat = new Map<string, number>();
  curTxs.forEach((t) => {
    if (!t.isSelfTransfer) curByCat.set(t.category, (curByCat.get(t.category) || 0) + t.amount);
  });
  const prevByCat = new Map<string, number>();
  prevTxs.forEach((t) => {
    if (!t.isSelfTransfer) prevByCat.set(t.category, (prevByCat.get(t.category) || 0) + t.amount);
  });

  const totalBudget = cats.reduce((s, c) => s + (c.budgetLimit || 0), 0) || prof.monthlyBudget || 0;
  const totalSpent = curTxs.filter((t) => !t.isSelfTransfer).reduce((s, t) => s + t.amount, 0);
  const prevTotalSpent = prevTxs.filter((t) => !t.isSelfTransfer).reduce((s, t) => s + t.amount, 0);
  const rolloverAmount = prof.rolloverEnabled ? Math.max(0, totalBudget - prevTotalSpent) : 0;
  const zeroBasedUnallocated = Math.round((hh.effectiveTotalMonthlyIncome || prof.monthlyBudget) - totalBudget);

  const categoryDeltas = cats
    .filter((c) => (c.budgetLimit || 0) > 0 || (curByCat.get(c.name) || 0) > 0)
    .map((c) => {
      const cur = Math.round(curByCat.get(c.name) || 0);
      const prev = Math.round(prevByCat.get(c.name) || 0);
      const limit = Math.round(c.budgetLimit || 0);
      const avg = prev > 0 ? Math.round((cur + prev) / 2) : cur;
      const suggested = avg > 0 ? Math.ceil((avg * 1.05) / 100) * 100 : limit;
      return { category: c.name, current: cur, prev, limit, suggested };
    })
    .sort((a, b) => b.current - a.current);

  return {
    currentMonth,
    prevMonth,
    totalBudget: Math.round(totalBudget),
    totalSpent: Math.round(totalSpent),
    prevTotalSpent: Math.round(prevTotalSpent),
    rolloverAmount: Math.round(rolloverAmount),
    zeroBasedUnallocated,
    categoryDeltas,
  };
}

export async function getGoalForecasts(): Promise<
  {
    goalId: string;
    name: string;
    remaining: number;
    requiredMonthly: number;
    status: 'completed' | 'on_track' | 'behind';
    etaMonth: string;
    tip: string;
  }[]
> {
  const [goals, burn] = await Promise.all([getGoalsV2(), getBurnRateSummary('30d')]);
  const monthlySurplus = Math.max(2000, burn.totalIncome - burn.totalSpent);
  const now = new Date();

  return goals.map((g) => {
    const remaining = Math.max(0, g.targetAmount - g.currentSaved);
    if (remaining === 0) {
      return {
        goalId: g.id,
        name: g.name,
        remaining: 0,
        requiredMonthly: 0,
        status: 'completed' as const,
        etaMonth: 'Achieved',
        tip: 'Goal reached! Celebrate & reallocate surplus.',
      };
    }
    const [ty, tm] = (g.targetDate || '2027-12').split('-').map(Number);
    const monthsLeft = Math.max(1, (ty - now.getFullYear()) * 12 + (tm - (now.getMonth() + 1)));
    const requiredMonthly = Math.ceil(remaining / monthsLeft);
    const alloc = g.monthlyAllocation && g.monthlyAllocation > 0 ? g.monthlyAllocation : Math.round(monthlySurplus / Math.max(1, goals.length));
    const etaMonths = Math.max(1, Math.ceil(remaining / Math.max(500, alloc)));
    const etaDate = new Date(now.getFullYear(), now.getMonth() + etaMonths, 1);
    const etaMonth = `${etaDate.getFullYear()}-${String(etaDate.getMonth() + 1).padStart(2, '0')}`;
    const behind = alloc < requiredMonthly;
    return {
      goalId: g.id,
      name: g.name,
      remaining,
      requiredMonthly,
      status: behind ? ('behind' as const) : ('on_track' as const),
      etaMonth,
      tip: behind
        ? `Need ₹${(requiredMonthly - alloc).toLocaleString()}/mo more to hit ${g.targetDate}.`
        : `On track at ₹${alloc.toLocaleString()}/mo.`,
    };
  });
}

export async function recordEmiPayment(emiId: string, amount?: number): Promise<void> {
  const db = await getDatabase();
  const emis = await getEmisV2();
  const target = emis.find((e) => e.id === emiId);
  if (!target) return;
  const payAmt = amount && amount > 0 ? amount : target.emiAmount;
  const monthlyRate = target.interestRate / 12 / 100;
  const interestPortion = Math.round(target.outstandingPrincipal * monthlyRate);
  const principalPortion = Math.max(0, Math.min(target.outstandingPrincipal, Math.round(payAmt - interestPortion)));
  const newOutstanding = Math.max(0, Math.round(target.outstandingPrincipal - principalPortion));
  const newMonthsPaid = target.monthsPaid + 1;
  const history = [...(target.repaymentHistory || [])];
  history.unshift({
    id: generateUuid('epay'),
    date: new Date().toISOString().substring(0, 10),
    amount: Math.round(payAmt),
    principalPortion,
    interestPortion,
  });

  await db.runAsync(
    `UPDATE finance_emis_v2
     SET paid_installments = ?, current_balance = ?,
         status = ?, repayment_history_json = ?
     WHERE id = ?`,
    newMonthsPaid,
    newOutstanding,
    newOutstanding > 0 ? 'active' : 'closed',
    JSON.stringify(history.slice(0, 36)),
    emiId
  );
}

export async function getDebtPayoffComparison(): Promise<{
  avalancheOrder: { loanName: string; rate: number; balance: number; monthsLeft: number }[];
  snowballOrder: { loanName: string; rate: number; balance: number; monthsLeft: number }[];
  totalDebt: number;
}> {
  const emis = (await getEmisV2()).filter((e) => e.isActive && e.outstandingPrincipal > 0);
  const toEntry = (e: EMIRecord) => ({
    loanName: e.loanName,
    rate: e.interestRate,
    balance: Math.round(e.outstandingPrincipal),
    monthsLeft: e.remainingMonths,
  });
  return {
    avalancheOrder: [...emis].sort((a, b) => b.interestRate - a.interestRate).map(toEntry),
    snowballOrder: [...emis].sort((a, b) => a.outstandingPrincipal - b.outstandingPrincipal).map(toEntry),
    totalDebt: Math.round(emis.reduce((s, e) => s + e.outstandingPrincipal, 0)),
  };
}

export async function getMultiGoalAllocationPlan(): Promise<
  { goalId: string; name: string; priority: string; recommendedMonthly: number }[]
> {
  const [goals, burn] = await Promise.all([getGoalsV2(), getBurnRateSummary('30d')]);
  const active = goals.filter((g) => g.currentSaved < g.targetAmount);
  if (active.length === 0) return [];
  const surplus = Math.max(3000, Math.round(burn.totalIncome - burn.totalSpent));
  const weights = active.map((g) => (g.priority === 'high' ? 3 : g.priority === 'medium' ? 2 : 1));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  return active.map((g, i) => ({
    goalId: g.id,
    name: g.name,
    priority: g.priority,
    recommendedMonthly: Math.round((surplus * weights[i]) / totalWeight),
  }));
}

export async function getTaxYearSummary(fyStartYear = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1): Promise<{
  fyLabel: string;
  ledgerIncome: number;
  ledgerBusinessExpense: number;
  ledgerTaxRelated: number;
}> {
  const txs = await getTransactionsV2({ timeRange: '1y' });
  const start = `${fyStartYear}-04-01`;
  const end = `${fyStartYear + 1}-03-31`;
  let ledgerIncome = 0;
  let ledgerBusinessExpense = 0;
  let ledgerTaxRelated = 0;
  for (const t of txs) {
    if (t.date < start || t.date > end || t.isSelfTransfer) continue;
    if (t.type === 'income') ledgerIncome += t.amount;
    else if (t.type === 'expense') {
      if (t.workspace === 'business') ledgerBusinessExpense += t.amount;
      if (/insurance|ppf|elss|tax|80c|80d|health/i.test(`${t.category} ${t.description || ''}`)) {
        ledgerTaxRelated += t.amount;
      }
    }
  }
  return {
    fyLabel: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
    ledgerIncome: Math.round(ledgerIncome),
    ledgerBusinessExpense: Math.round(ledgerBusinessExpense),
    ledgerTaxRelated: Math.round(ledgerTaxRelated),
  };
}

export async function getMemberPermissions(): Promise<Record<string, 'admin' | 'editor' | 'viewer'>> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>('SELECT * FROM finance_member_permissions');
    const map: Record<string, 'admin' | 'editor' | 'viewer'> = {};
    rows.forEach((r) => {
      map[r.member_id] = r.role as 'admin' | 'editor' | 'viewer';
    });
    return map;
  } catch {
    return {};
  }
}

export async function saveMemberPermission(memberId: string, role: 'admin' | 'editor' | 'viewer'): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO finance_member_permissions (member_id, role, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(member_id) DO UPDATE SET role = excluded.role, updated_at = excluded.updated_at`,
    memberId,
    role,
    new Date().toISOString()
  );
}

export async function getSimplifiedSettlements(): Promise<
  { from: string; to: string; amount: number }[]
> {
  const [splits, p2p] = await Promise.all([getSplits(false), getP2PLoans()]);
  const list: { from: string; to: string; amount: number }[] = [];
  const byPerson = new Map<string, number>();

  for (const s of splits) {
    if (s.isSettled) continue;
    const payer = s.paidByMemberId && s.paidByMemberId !== 'personal' ? s.paidByMemberId : 'You';
    if (payer === 'You') {
      byPerson.set(s.memberName, (byPerson.get(s.memberName) || 0) + s.shareAmount);
    } else {
      byPerson.set(payer, (byPerson.get(payer) || 0) - s.shareAmount);
    }
  }
  for (const l of p2p) {
    if (l.isSettled) continue;
    const bal = Math.max(0, l.amount - l.paidAmount);
    if (l.direction === 'lent') {
      byPerson.set(l.personName, (byPerson.get(l.personName) || 0) + bal);
    } else {
      byPerson.set(l.personName, (byPerson.get(l.personName) || 0) - bal);
    }
  }
  byPerson.forEach((net, person) => {
    if (net > 1) list.push({ from: person, to: 'You', amount: Math.round(net) });
    else if (net < -1) list.push({ from: 'You', to: person, amount: Math.round(Math.abs(net)) });
  });
  return list.sort((a, b) => b.amount - a.amount);
}

export async function getStudentAllowances(): Promise<import('./finance-types').StudentAllowance[]> {
  const db = await getDatabase();
  try {
    const rows = await db.getAllAsync<any>('SELECT * FROM finance_student_allowances');
    const nowMonth = new Date().toISOString().substring(0, 7);
    const txs = await getTransactionsV2({ type: 'expense', month: nowMonth });
    return rows.map((r) => {
      const spentThisMonth = txs
        .filter((t) => !t.isSelfTransfer && (t.spentOn === r.member_id || t.spentOn?.toLowerCase() === r.member_name.toLowerCase()))
        .reduce((s, t) => s + t.amount, 0);
      return {
        id: r.id,
        memberId: r.member_id,
        memberName: r.member_name,
        monthlyAllowance: Number(r.monthly_allowance || 0),
        spentThisMonth: Math.round(spentThisMonth),
      };
    });
  } catch {
    return [];
  }
}

export async function saveStudentAllowance(memberId: string, memberName: string, monthlyAllowance: number): Promise<void> {
  const db = await getDatabase();
  const id = `stu_${memberId}`;
  await db.runAsync(
    `INSERT INTO finance_student_allowances (id, member_id, member_name, monthly_allowance, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET monthly_allowance = excluded.monthly_allowance, member_name = excluded.member_name, updated_at = excluded.updated_at`,
    id,
    memberId,
    memberName,
    monthlyAllowance,
    new Date().toISOString()
  );
}

export async function getLifestyleInflationReport(): Promise<{
  recentAvgMonthly: number;
  priorAvgMonthly: number;
  inflationPct: number;
  status: 'healthy' | 'creeping' | 'alert';
}> {
  const txs = await getTransactionsV2({ type: 'expense', timeRange: '1y' });
  const now = new Date();
  const recentMonths = new Set<string>();
  const priorMonths = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const d1 = new Date(now.getFullYear(), now.getMonth() - i, 1);
    recentMonths.add(`${d1.getFullYear()}-${String(d1.getMonth() + 1).padStart(2, '0')}`);
    const d2 = new Date(now.getFullYear(), now.getMonth() - (i + 3), 1);
    priorMonths.add(`${d2.getFullYear()}-${String(d2.getMonth() + 1).padStart(2, '0')}`);
  }
  let recentSum = 0;
  let priorSum = 0;
  for (const t of txs) {
    if (t.isSelfTransfer) continue;
    const m = t.date.substring(0, 7);
    if (recentMonths.has(m)) recentSum += t.amount;
    else if (priorMonths.has(m)) priorSum += t.amount;
  }
  const recentAvgMonthly = Math.round(recentSum / 3);
  const priorAvgMonthly = Math.round(priorSum / 3);
  const inflationPct = priorAvgMonthly > 0 ? Math.round(((recentAvgMonthly - priorAvgMonthly) / priorAvgMonthly) * 100) : 0;
  const status = inflationPct >= 15 ? 'alert' : inflationPct >= 6 ? 'creeping' : 'healthy';
  return { recentAvgMonthly, priorAvgMonthly, inflationPct, status };
}

export async function getCashFlowForecast(months = 3): Promise<{ month: string; projectedNet: number }[]> {
  const [hh, burn, emis, bills] = await Promise.all([
    getCombinedHouseholdIncome(),
    getBurnRateSummary('30d'),
    getEmisV2(),
    getBillReminders(),
  ]);
  const inflow = Math.max(hh.effectiveTotalMonthlyIncome, burn.totalIncome);
  const fixedEmi = emis.filter((e) => e.isActive).reduce((s, e) => s + e.emiAmount, 0);
  const fixedBills = bills.filter((b) => b.enabled && b.subscriptionStatus !== 'cancelled').reduce((s, b) => s + b.amount, 0);
  const variableSpend = Math.max(0, burn.totalSpent - fixedEmi - fixedBills);
  const monthlyNet = Math.round(inflow - (fixedEmi + fixedBills + variableSpend));
  const now = new Date();
  const out: { month: string; projectedNet: number }[] = [];
  for (let i = 1; i <= months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push({
      month: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      projectedNet: monthlyNet * i,
    });
  }
  return out;
}

export async function getAnnualSummary(year = new Date().getFullYear()): Promise<{
  year: number;
  totalIncome: number;
  totalExpense: number;
  netSaved: number;
  savingsRate: number;
  topCategory: string;
}> {
  const txs = await getTransactionsV2({ timeRange: '1y' });
  let totalIncome = 0;
  let totalExpense = 0;
  const catMap = new Map<string, number>();
  for (const t of txs) {
    if (!t.date.startsWith(String(year)) || t.isSelfTransfer) continue;
    if (t.type === 'income') totalIncome += t.amount;
    else if (t.type === 'expense') {
      totalExpense += t.amount;
      catMap.set(t.category, (catMap.get(t.category) || 0) + t.amount);
    }
  }
  const topCategory = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
  const netSaved = Math.round(totalIncome - totalExpense);
  const savingsRate = totalIncome > 0 ? Math.round((netSaved / totalIncome) * 100) : 0;
  return { year, totalIncome: Math.round(totalIncome), totalExpense: Math.round(totalExpense), netSaved, savingsRate, topCategory };
}

export async function generatePrintableFinanceReport(): Promise<string> {
  const [nw, burn, annual, inflation] = await Promise.all([
    getNetWorthSummaryV2(),
    getBurnRateSummary('30d'),
    getAnnualSummary(),
    getLifestyleInflationReport(),
  ]);
  return [
    `NEURO FINANCE REPORT (${new Date().toISOString().substring(0, 10)})`,
    `==========================================`,
    `Net Worth: ₹${Math.round(nw.netWorth).toLocaleString()} (Assets ₹${Math.round(nw.totalAssets).toLocaleString()} | Liabilities ₹${Math.round(nw.totalLiabilities).toLocaleString()})`,
    `30D Cashflow: Income ₹${Math.round(burn.totalIncome).toLocaleString()} | Expense ₹${Math.round(burn.totalSpent).toLocaleString()} | Savings Rate ${burn.netSavingsRate}%`,
    `Annual (${annual.year}): Income ₹${annual.totalIncome.toLocaleString()} | Expense ₹${annual.totalExpense.toLocaleString()} | Net Saved ₹${annual.netSaved.toLocaleString()} | Top Category: ${annual.topCategory}`,
    `Lifestyle Inflation (3M vs Prior 3M): ${inflation.inflationPct >= 0 ? '+' : ''}${inflation.inflationPct}% (${inflation.status.toUpperCase()})`,
  ].join('\n');
}
