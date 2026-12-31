// Women's Health & Cycle Tracking Engine
// Parity with Flo, Clue, Natural Cycles, and neuro_ninja_web

import { getDatabase } from '../database/database';
import type {
  WomensHealthProfile,
  WomensHealthLog,
  CycleStats,
  CyclePhase,
  PregnancyProfile,
  ConfirmedPeriodEpisode,
  FlowLevel,
} from './body-types';
import { CYCLE_PHASE_META } from './body-types';

/** Local YYYY-MM-DD formatter (avoids UTC off-by-one shifts in non-UTC timezones) */
export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Local YYYY-MM-DD parser */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2000, (m || 1) - 1, d || 1);
}

/** Whole-day difference (b - a) using local midnight */
export function diffLocalDays(aStr: string, bStr: string): number {
  const a = parseLocalDate(aStr);
  const b = parseLocalDate(bStr);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function addLocalDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export class WomensHealthEngine {
  private getTodayStr(): string {
    return formatLocalDate(new Date());
  }

  // ────────── Profile Operations ──────────
  async getProfile(): Promise<WomensHealthProfile> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{
      user_id: string;
      mode: string;
      average_cycle_length: number;
      average_period_length: number;
      last_period_start_date: string | null;
      is_irregular: number;
      pregnancy_profile_json: string | null;
      updated_at: string;
    }>('SELECT * FROM womens_health_profiles WHERE user_id = ?', ['default_user']);

    if (!row) {
      // Do NOT auto-seed a fake period start date; wait for explicit user confirmation.
      const defaultProfile: WomensHealthProfile = {
        userId: 'default_user',
        mode: 'cycle',
        averageCycleLength: 28,
        averagePeriodLength: 5,
        lastPeriodStartDate: undefined,
        isIrregular: false,
        privacyPinEnabled: false,
        updatedAt: new Date().toISOString(),
      };

      await db.runAsync(
        `INSERT INTO womens_health_profiles (
          user_id, mode, average_cycle_length, average_period_length,
          last_period_start_date, is_irregular, pregnancy_profile_json,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          defaultProfile.userId,
          defaultProfile.mode,
          defaultProfile.averageCycleLength,
          defaultProfile.averagePeriodLength,
          null,
          0,
          null,
          defaultProfile.updatedAt,
        ]
      );
      return defaultProfile;
    }

    let pregnancyProfile: PregnancyProfile | undefined;
    if (row.pregnancy_profile_json) {
      try {
        pregnancyProfile = JSON.parse(row.pregnancy_profile_json);
      } catch (e) {
        console.warn('[WomensHealthEngine] Failed to parse pregnancy json:', e);
      }
    }

    return {
      userId: row.user_id,
      mode: (row.mode as any) || 'cycle',
      averageCycleLength: row.average_cycle_length || 28,
      averagePeriodLength: row.average_period_length || 5,
      lastPeriodStartDate: row.last_period_start_date ?? undefined,
      isIrregular: Boolean(row.is_irregular),
      pregnancyProfile,
      privacyPinEnabled: false,
      updatedAt: row.updated_at,
    };
  }

  async saveProfile(profile: Partial<WomensHealthProfile>): Promise<WomensHealthProfile> {
    const current = await this.getProfile();
    const updated: WomensHealthProfile = {
      ...current,
      ...profile,
      updatedAt: new Date().toISOString(),
    };

    const db = await getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO womens_health_profiles (
        user_id, mode, average_cycle_length, average_period_length,
        last_period_start_date, is_irregular, pregnancy_profile_json,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        updated.userId,
        updated.mode,
        updated.averageCycleLength,
        updated.averagePeriodLength,
        updated.lastPeriodStartDate ?? null,
        updated.isIrregular ? 1 : 0,
        updated.pregnancyProfile ? JSON.stringify(updated.pregnancyProfile) : null,
        updated.updatedAt,
      ]
    );

    return updated;
  }

  // ────────── Daily Logs ──────────
  async getTodayLog(date?: string): Promise<WomensHealthLog | null> {
    const targetDate = date || this.getTodayStr();
    const db = await getDatabase();
    const row = await db.getFirstAsync<{
      log_id: string;
      date: string;
      is_period_start: number;
      is_period_end: number;
      flow_level: string | null;
      symptoms_json: string | null;
      moods_json: string | null;
      bbt_celsius: number | null;
      cervical_mucus: string | null;
      notes: string | null;
      created_at: string;
    }>('SELECT * FROM womens_health_logs WHERE date = ?', [targetDate]);

    if (!row) return null;

    let symptoms: string[] = [];
    let moods: string[] = [];
    try {
      if (row.symptoms_json) symptoms = JSON.parse(row.symptoms_json);
      if (row.moods_json) moods = JSON.parse(row.moods_json);
    } catch (e) {
      console.warn('[WomensHealthEngine] Error parsing symptoms/moods JSON:', e);
    }

    return {
      logId: row.log_id,
      date: row.date,
      isPeriodStart: Boolean(row.is_period_start),
      isPeriodEnd: Boolean(row.is_period_end),
      flowLevel: (row.flow_level as any) ?? undefined,
      symptoms,
      moods,
      bbtCelsius: row.bbt_celsius ?? undefined,
      cervicalMucus: (row.cervical_mucus as any) ?? undefined,
      notes: row.notes ?? undefined,
      createdAt: row.created_at,
    };
  }

  async saveTodayLog(log: Partial<WomensHealthLog>, date?: string): Promise<WomensHealthLog> {
    const targetDate = date || this.getTodayStr();
    const current = (await this.getTodayLog(targetDate)) || {
      logId: `wh_log_${Date.now()}`,
      date: targetDate,
      isPeriodStart: false,
      isPeriodEnd: false,
      symptoms: [],
      moods: [],
      createdAt: new Date().toISOString(),
    };

    const updated: WomensHealthLog = {
      ...current,
      ...log,
      date: targetDate,
    };

    const db = await getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO womens_health_logs (
        log_id, date, is_period_start, is_period_end, flow_level,
        symptoms_json, moods_json, bbt_celsius, cervical_mucus, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        updated.logId,
        updated.date,
        updated.isPeriodStart ? 1 : 0,
        updated.isPeriodEnd ? 1 : 0,
        updated.flowLevel ?? null,
        JSON.stringify(updated.symptoms || []),
        JSON.stringify(updated.moods || []),
        updated.bbtCelsius ?? null,
        updated.cervicalMucus ?? null,
        updated.notes ?? null,
        updated.createdAt,
      ]
    );

    // Keep profile lastPeriodStartDate & cycle averages synced with confirmed SQLite logs
    if (
      'isPeriodStart' in log ||
      'isPeriodEnd' in log ||
      'flowLevel' in log
    ) {
      await this.syncProfileFromLogs();
    }

    // Gamification Hook: Logging cycle symptoms/period awards coins & deals combat damage once!
    try {
      const { realmEventEngine } = await import('../shinobi-realm/realm-event-engine');
      await realmEventEngine.emitAction({
        dedupeKey: `womens_health:${targetDate}`,
        source: 'vitality_log',
        actionKey: 'womens_health_checkin',
        actionLabel: 'Balanced Hormonal Energy — Struck the Villain!',
        baseAmount: 50,
        domain: 'health',
        verification: 'self',
      });
    } catch (err) {
      console.warn('[WomensHealthEngine] Combat reward error:', err);
    }

    return updated;
  }

  // ────────── Confirmed Period Episodes (Single Source of Truth) ──────────
  async getAllPeriodLogs(): Promise<WomensHealthLog[]> {
    const db = await getDatabase();
    try {
      const rows = await db.getAllAsync<any>(
        `SELECT * FROM womens_health_logs
         WHERE is_period_start = 1 OR is_period_end = 1 OR flow_level IS NOT NULL
         ORDER BY date ASC`
      );
      return rows.map((row) => {
        let symptoms: string[] = [];
        let moods: string[] = [];
        try {
          if (row.symptoms_json) symptoms = JSON.parse(row.symptoms_json);
          if (row.moods_json) moods = JSON.parse(row.moods_json);
        } catch {
          // ignore malformed json
        }
        return {
          logId: row.log_id,
          date: row.date,
          isPeriodStart: Boolean(row.is_period_start),
          isPeriodEnd: Boolean(row.is_period_end),
          flowLevel: (row.flow_level as FlowLevel) ?? undefined,
          symptoms,
          moods,
          bbtCelsius: row.bbt_celsius ?? undefined,
          cervicalMucus: (row.cervical_mucus as any) ?? undefined,
          notes: row.notes ?? undefined,
          createdAt: row.created_at,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Builds confirmed period episodes strictly from user-recorded SQLite logs.
   * Never fabricates or auto-confirms predicted dates.
   */
  async getConfirmedPeriodEpisodes(): Promise<ConfirmedPeriodEpisode[]> {
    const logs = await this.getAllPeriodLogs();
    if (logs.length === 0) return [];

    const activeDatesSet = new Set<string>();
    const startDates = logs.filter((l) => l.isPeriodStart).map((l) => l.date);
    const endDates = logs.filter((l) => l.isPeriodEnd).map((l) => l.date);

    // 1) Add every explicitly logged period/flow day
    for (const l of logs) {
      if (l.isPeriodStart || l.isPeriodEnd || l.flowLevel) {
        activeDatesSet.add(l.date);
      }
    }

    // 2) Expand confirmed start → end spans (1..12 days)
    for (const start of startDates) {
      const matchEnd = endDates.find((end) => {
        const gap = diffLocalDays(start, end);
        return gap >= 1 && gap <= 12;
      });
      if (matchEnd) {
        const gap = diffLocalDays(start, matchEnd);
        for (let i = 0; i <= gap; i += 1) {
          activeDatesSet.add(addLocalDays(start, i));
        }
      }
    }

    // 3) Group sorted confirmed dates into contiguous episodes
    const sorted = Array.from(activeDatesSet).sort();
    const episodes: ConfirmedPeriodEpisode[] = [];
    const endSet = new Set(endDates);
    const todayStr = this.getTodayStr();

    for (const d of sorted) {
      const prev = episodes[episodes.length - 1];
      if (prev && diffLocalDays(prev.endDate, d) === 1) {
        prev.endDate = d;
        prev.days.push(d);
      } else {
        episodes.push({ startDate: d, endDate: d, days: [d], isOngoing: false });
      }
    }

    for (const ep of episodes) {
      const hasExplicitEnd = ep.days.some((d) => endSet.has(d));
      const daysSinceStart = diffLocalDays(ep.startDate, todayStr);
      ep.isOngoing = !hasExplicitEnd && daysSinceStart >= 0 && daysSinceStart <= 7 && ep.endDate === todayStr;
    }

    return episodes;
  }

  /**
   * Recomputes lastPeriodStartDate, averageCycleLength, and averagePeriodLength
   * strictly from confirmed user episodes in SQLite.
   */
  async syncProfileFromLogs(): Promise<WomensHealthProfile> {
    const profile = await this.getProfile();
    const episodes = await this.getConfirmedPeriodEpisodes();

    if (episodes.length === 0) {
      return this.saveProfile({
        lastPeriodStartDate: undefined,
        isIrregular: false,
      });
    }

    const latestStart = episodes[episodes.length - 1].startDate;

    // Learn average cycle length from consecutive confirmed episode starts (15..60d)
    const cycleGaps: number[] = [];
    for (let i = 0; i < episodes.length - 1; i += 1) {
      const gap = diffLocalDays(episodes[i].startDate, episodes[i + 1].startDate);
      if (gap >= 15 && gap <= 60) cycleGaps.push(gap);
    }

    let avgCycle = profile.averageCycleLength || 28;
    let isIrregular = profile.isIrregular;
    if (cycleGaps.length >= 1) {
      avgCycle = Math.round(cycleGaps.reduce((a, b) => a + b, 0) / cycleGaps.length);
      const variation = Math.max(...cycleGaps) - Math.min(...cycleGaps);
      isIrregular = cycleGaps.length >= 2 ? variation > 7 || avgCycle < 21 || avgCycle > 35 : avgCycle < 21 || avgCycle > 35;
    }

    // Learn average period duration from confirmed episodes with >= 2 days
    const multiDayDurs = episodes.filter((e) => e.days.length >= 2 && e.days.length <= 12).map((e) => e.days.length);
    const avgPeriod =
      multiDayDurs.length >= 1
        ? Math.round(multiDayDurs.reduce((a, b) => a + b, 0) / multiDayDurs.length)
        : profile.averagePeriodLength || 5;

    return this.saveProfile({
      lastPeriodStartDate: latestStart,
      averageCycleLength: avgCycle,
      averagePeriodLength: avgPeriod,
      isIrregular,
    });
  }

  /**
   * Explicitly mark a date as Period Start (with optional flow level).
   */
  async setPeriodStart(date: string, flowLevel: FlowLevel = 'medium'): Promise<WomensHealthLog> {
    return this.saveTodayLog({ isPeriodStart: true, flowLevel }, date);
  }

  /**
   * Explicitly mark a date as Period End.
   */
  async setPeriodEnd(date: string): Promise<WomensHealthLog> {
    const existing = await this.getTodayLog(date);
    return this.saveTodayLog(
      { isPeriodEnd: true, flowLevel: existing?.flowLevel ?? 'light' },
      date
    );
  }

  /**
   * Remove only the period markers/flow for a date while preserving notes, symptoms, moods & BBT.
   */
  async clearPeriodMark(date: string): Promise<void> {
    const db = await getDatabase();
    const existing = await this.getTodayLog(date);
    if (!existing) return;

    await db.runAsync(
      `UPDATE womens_health_logs
       SET is_period_start = 0, is_period_end = 0, flow_level = NULL
       WHERE date = ?`,
      [date]
    );
    await this.syncProfileFromLogs();
  }

  /**
   * Batch save manual period dates from Calendar "Log / Edit Period" multi-select mode.
   * Automatically assigns is_period_start / is_period_end for each contiguous span.
   */
  async applyManualPeriodDates(finalSelectedDates: string[], previouslyConfirmedDates: string[]): Promise<void> {
    const db = await getDatabase();
    const finalSet = new Set(finalSelectedDates);
    const toClear = previouslyConfirmedDates.filter((d) => !finalSet.has(d));

    // Clear removed dates (preserve symptoms/moods/notes/BBT)
    for (const date of toClear) {
      await db.runAsync(
        `UPDATE womens_health_logs
         SET is_period_start = 0, is_period_end = 0, flow_level = NULL
         WHERE date = ?`,
        [date]
      );
    }

    // Group final selected dates into contiguous blocks
    const sorted = Array.from(finalSet).sort();
    const blocks: string[][] = [];
    for (const d of sorted) {
      const prev = blocks[blocks.length - 1];
      if (prev && diffLocalDays(prev[prev.length - 1], d) === 1) {
        prev.push(d);
      } else {
        blocks.push([d]);
      }
    }

    for (const block of blocks) {
      for (let i = 0; i < block.length; i += 1) {
        const date = block[i];
        const isStart = i === 0;
        const isEnd = block.length >= 2 && i === block.length - 1;
        const existing = await this.getTodayLog(date);
        const logId = existing?.logId || `wh_log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const createdAt = existing?.createdAt || new Date().toISOString();
        const flow = existing?.flowLevel ?? 'medium';

        await db.runAsync(
          `INSERT OR REPLACE INTO womens_health_logs (
            log_id, date, is_period_start, is_period_end, flow_level,
            symptoms_json, moods_json, bbt_celsius, cervical_mucus, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            logId,
            date,
            isStart ? 1 : 0,
            isEnd ? 1 : 0,
            flow,
            JSON.stringify(existing?.symptoms || []),
            JSON.stringify(existing?.moods || []),
            existing?.bbtCelsius ?? null,
            existing?.cervicalMucus ?? null,
            existing?.notes ?? null,
            createdAt,
          ]
        );
      }
    }

    await this.syncProfileFromLogs();
  }

  // ────────── Cycle Statistics & Prediction Engine ──────────
  async calculateCycleStats(targetDateStr?: string): Promise<CycleStats> {
    const date = targetDateStr || this.getTodayStr();
    const [profile, todayLog, episodes] = await Promise.all([
      this.getProfile(),
      this.getTodayLog(date),
      this.getConfirmedPeriodEpisodes(),
    ]);

    const cycleLength = profile.averageCycleLength || 28;
    const periodLength = profile.averagePeriodLength || 5;
    const lastConfirmedStart = episodes.length > 0 ? episodes[episodes.length - 1].startDate : undefined;
    const hasConfirmedHistory = Boolean(lastConfirmedStart);

    // No confirmed period history yet → do NOT fabricate cycle day / predictions
    if (!lastConfirmedStart) {
      return {
        currentCycleDay: 0,
        totalCycleDays: cycleLength,
        predictedPhase: 'follicular',
        daysUntilNextPeriod: 0,
        isFertileWindow: false,
        conceptionProbability: 'low',
        nextPeriodStartDate: '',
        ovulationDate: '',
        phaseMeta: CYCLE_PHASE_META.follicular,
        todayLog,
        pregnancy: undefined,
        isLate: false,
        daysLate: 0,
        hasConfirmedHistory: false,
        lastConfirmedPeriodStart: undefined,
        averagePeriodLength: periodLength,
      };
    }

    // Calculate days elapsed since last CONFIRMED period start (local timezone)
    const daysSinceLmp = Math.max(0, diffLocalDays(lastConfirmedStart, date));

    // Stop silently wrapping past expected period day (Flo & Clue "Period X days late" logic)
    const rawDay = daysSinceLmp + 1;
    const isLate = rawDay > cycleLength;
    const daysLate = isLate ? rawDay - cycleLength : 0;
    const currentCycleDay = rawDay;
    const ovulationDay = Math.round(cycleLength - 14); // Standard luteal phase is ~14 days

    // Determine predicted cycle phase
    let predictedPhase: CyclePhase = 'follicular';
    const isTodayConfirmedPeriod = episodes.some((ep) => ep.days.includes(date));
    if (isTodayConfirmedPeriod) {
      predictedPhase = 'menstrual';
    } else if (currentCycleDay <= periodLength && !isLate) {
      predictedPhase = 'menstrual';
    } else if (currentCycleDay < ovulationDay - 1) {
      predictedPhase = 'follicular';
    } else if (currentCycleDay <= ovulationDay + 1) {
      predictedPhase = 'ovulation';
    } else {
      predictedPhase = 'luteal';
    }

    // Fertile window calculation (5 days before ovulation + 1 day after)
    const fertileStart = ovulationDay - 5;
    const fertileEnd = ovulationDay + 1;
    const isFertileWindow = !isLate && currentCycleDay >= fertileStart && currentCycleDay <= fertileEnd;

    let conceptionProbability: 'low' | 'medium' | 'high' | 'peak' = 'low';
    if (!isLate) {
      if (currentCycleDay === ovulationDay) {
        conceptionProbability = 'peak';
      } else if (currentCycleDay >= ovulationDay - 2 && currentCycleDay < ovulationDay) {
        conceptionProbability = 'high';
      } else if (isFertileWindow) {
        conceptionProbability = 'medium';
      }
    }

    // Days until next predicted period
    const daysUntilNextPeriod = isLate ? 0 : Math.max(0, cycleLength - currentCycleDay + 1);
    const nextPeriodStartDate = addLocalDays(lastConfirmedStart, cycleLength);
    const ovulationDate = addLocalDays(lastConfirmedStart, ovulationDay - 1);

    // Pregnancy Calculation if in Pregnancy Mode
    let pregnancy: PregnancyProfile | undefined;
    if (profile.mode === 'pregnancy') {
      const totalDays = Math.max(0, diffLocalDays(lastConfirmedStart, date));
      const currentWeek = Math.min(40, Math.floor(totalDays / 7) + 1);
      const currentDay = totalDays % 7;
      const currentTrimester = currentWeek <= 13 ? 1 : currentWeek <= 26 ? 2 : 3;

      const dueDate = addLocalDays(lastConfirmedStart, 280);

      const fruitSizes: Record<number, string> = {
        4: 'Poppy Seed (1mm)',
        8: 'Raspberry (1.6cm)',
        12: 'Plum (5.4cm)',
        16: 'Avocado (11.6cm)',
        20: 'Banana (25.6cm)',
        24: 'Cantaloupe (30cm)',
        28: 'Eggplant (37.6cm)',
        32: 'Squash (42.4cm)',
        36: 'Papaya (47.4cm)',
        40: 'Watermelon (51.2cm)',
      };

      const matchedWeek = Object.keys(fruitSizes)
        .map(Number)
        .sort((a, b) => b - a)
        .find((w) => currentWeek >= w) || 4;

      pregnancy = {
        lmpDate: lastConfirmedStart,
        dueDate,
        currentWeek,
        currentDay,
        currentTrimester: currentTrimester as 1 | 2 | 3,
        babySizeComparison: fruitSizes[matchedWeek] || 'Little Sprout 🌱',
        milestoneDescription:
          currentTrimester === 1
            ? 'First Trimester: Vital organ formation and neural tube development.'
            : currentTrimester === 2
            ? 'Second Trimester: Senses developing, rapid growth, flutter movements.'
            : 'Third Trimester: Lung maturation, rapid brain expansion, final nesting.',
      };
    }

    return {
      currentCycleDay,
      totalCycleDays: cycleLength,
      predictedPhase,
      daysUntilNextPeriod,
      isFertileWindow,
      conceptionProbability,
      nextPeriodStartDate,
      ovulationDate,
      phaseMeta: CYCLE_PHASE_META[predictedPhase],
      todayLog,
      pregnancy,
      isLate,
      daysLate,
      hasConfirmedHistory,
      lastConfirmedPeriodStart: lastConfirmedStart,
      averagePeriodLength: periodLength,
    };
  }

  // ────────── Flo & Clue Parity: History, Learning, Patterns & Export ──────────
  async getLogsInRange(startDate: string, endDate: string): Promise<Record<string, WomensHealthLog>> {
    const db = await getDatabase();
    try {
      const rows = await db.getAllAsync<any>(
        'SELECT * FROM womens_health_logs WHERE date >= ? AND date <= ? ORDER BY date ASC',
        [startDate, endDate]
      );
      const map: Record<string, WomensHealthLog> = {};
      for (const row of rows) {
        let symptoms: string[] = [];
        let moods: string[] = [];
        try {
          if (row.symptoms_json) symptoms = JSON.parse(row.symptoms_json);
          if (row.moods_json) moods = JSON.parse(row.moods_json);
        } catch {
          // ignore malformed json
        }
        map[row.date] = {
          logId: row.log_id,
          date: row.date,
          isPeriodStart: Boolean(row.is_period_start),
          isPeriodEnd: Boolean(row.is_period_end),
          flowLevel: (row.flow_level as any) ?? undefined,
          symptoms,
          moods,
          bbtCelsius: row.bbt_celsius ?? undefined,
          cervicalMucus: (row.cervical_mucus as any) ?? undefined,
          notes: row.notes ?? undefined,
          createdAt: row.created_at,
        };
      }
      return map;
    } catch {
      return {};
    }
  }

  async markPeriodEnded(date?: string): Promise<WomensHealthLog> {
    const targetDate = date || this.getTodayStr();
    return this.saveTodayLog({ isPeriodEnd: true }, targetDate);
  }

  async getCycleHistoryAndStats(): Promise<{
    cyclesCount: number;
    avgCycleLength: number;
    avgPeriodLength: number;
    minCycle: number;
    maxCycle: number;
    variation: number;
    isIrregular: boolean;
    recentLengths: { startDate: string; lengthDays: number }[];
  }> {
    const db = await getDatabase();
    const profile = await this.getProfile();
    const fallbackCycle = profile.averageCycleLength || 28;
    const fallbackPeriod = profile.averagePeriodLength || 5;

    try {
      const starts = await db.getAllAsync<{ date: string }>(
        'SELECT date FROM womens_health_logs WHERE is_period_start = 1 ORDER BY date ASC'
      );
      const ends = await db.getAllAsync<{ date: string }>(
        'SELECT date FROM womens_health_logs WHERE is_period_end = 1 ORDER BY date ASC'
      );

      const lengths: { startDate: string; lengthDays: number }[] = [];
      for (let i = 0; i < starts.length - 1; i += 1) {
        const d1 = new Date(starts[i].date).getTime();
        const d2 = new Date(starts[i + 1].date).getTime();
        const gap = Math.round((d2 - d1) / 86_400_000);
        if (gap >= 15 && gap <= 60) {
          lengths.push({ startDate: starts[i].date, lengthDays: gap });
        }
      }

      const periodDurs: number[] = [];
      for (const s of starts) {
        const sTime = new Date(s.date).getTime();
        const matchEnd = ends.find((e) => {
          const eTime = new Date(e.date).getTime();
          const gap = Math.round((eTime - sTime) / 86_400_000);
          return gap >= 1 && gap <= 12;
        });
        if (matchEnd) {
          periodDurs.push(
            Math.round((new Date(matchEnd.date).getTime() - sTime) / 86_400_000) + 1
          );
        }
      }

      if (lengths.length === 0) {
        return {
          cyclesCount: starts.length,
          avgCycleLength: fallbackCycle,
          avgPeriodLength: periodDurs.length
            ? Math.round(periodDurs.reduce((a, b) => a + b, 0) / periodDurs.length)
            : fallbackPeriod,
          minCycle: fallbackCycle,
          maxCycle: fallbackCycle,
          variation: 0,
          isIrregular: Boolean(profile.isIrregular),
          recentLengths: [],
        };
      }

      const vals = lengths.map((l) => l.lengthDays);
      const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
      const minCycle = Math.min(...vals);
      const maxCycle = Math.max(...vals);
      const variation = maxCycle - minCycle;
      const isIrregular = variation > 7 || avg < 21 || avg > 35;

      // Adaptively learn average cycle length when >= 2 valid cycles are logged
      if (lengths.length >= 2 && avg !== profile.averageCycleLength) {
        await this.saveProfile({ averageCycleLength: avg, isIrregular });
      }

      return {
        cyclesCount: lengths.length,
        avgCycleLength: avg,
        avgPeriodLength: periodDurs.length
          ? Math.round(periodDurs.reduce((a, b) => a + b, 0) / periodDurs.length)
          : fallbackPeriod,
        minCycle,
        maxCycle,
        variation,
        isIrregular,
        recentLengths: lengths.slice(-6).reverse(),
      };
    } catch {
      return {
        cyclesCount: 0,
        avgCycleLength: fallbackCycle,
        avgPeriodLength: fallbackPeriod,
        minCycle: fallbackCycle,
        maxCycle: fallbackCycle,
        variation: 0,
        isIrregular: false,
        recentLengths: [],
      };
    }
  }

  async getRecentBbtHistory(days = 14): Promise<{ date: string; temp: number }[]> {
    const db = await getDatabase();
    try {
      const rows = await db.getAllAsync<{ date: string; bbt_celsius: number }>(
        'SELECT date, bbt_celsius FROM womens_health_logs WHERE bbt_celsius IS NOT NULL ORDER BY date DESC LIMIT ?',
        [days]
      );
      return rows
        .map((r) => ({ date: r.date, temp: Number(r.bbt_celsius) }))
        .filter((r) => Number.isFinite(r.temp) && r.temp > 34 && r.temp < 41)
        .reverse();
    } catch {
      return [];
    }
  }

  async getSymptomPatterns(): Promise<{ symptom: string; count: number; tip: string }[]> {
    const db = await getDatabase();
    try {
      const rows = await db.getAllAsync<{ symptoms_json: string | null }>(
        'SELECT symptoms_json FROM womens_health_logs WHERE symptoms_json IS NOT NULL ORDER BY date DESC LIMIT 90'
      );
      const counts: Record<string, number> = {};
      for (const r of rows) {
        if (!r.symptoms_json) continue;
        try {
          const list = JSON.parse(r.symptoms_json) as string[];
          for (const s of list) counts[s] = (counts[s] || 0) + 1;
        } catch {
          // ignore
        }
      }
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([symptom, count]) => ({
          symptom,
          count,
          tip:
            symptom === 'cramps'
              ? 'Warmth & gentle stretching often ease recurring cramps.'
              : symptom === 'headache'
                ? 'Hydration & restful breaks help reduce cycle headaches.'
                : symptom === 'bloating'
                  ? 'Warm herbal tea & lower sodium soothe bloating.'
                  : 'Logged frequently across recent check-ins.',
        }));
    } catch {
      return [];
    }
  }

  async exportDoctorSummaryText(): Promise<string> {
    const [stats, history, patterns] = await Promise.all([
      this.calculateCycleStats(),
      this.getCycleHistoryAndStats(),
      this.getSymptomPatterns(),
    ]);
    return [
      `NEURONINJA CYCLE SUMMARY (${this.getTodayStr()})`,
      `======================================`,
      `Current Cycle Day: ${stats.currentCycleDay} of ${stats.totalCycleDays}${stats.isLate ? ` (${stats.daysLate}d late)` : ''}`,
      `Current Phase: ${stats.phaseMeta.name}`,
      `Average Cycle Length: ${history.avgCycleLength} days (${history.minCycle}-${history.maxCycle}d, variation ±${Math.round(history.variation / 2)}d)`,
      `Average Period Length: ${history.avgPeriodLength} days`,
      `Regularity: ${history.isIrregular ? 'Variable / Irregular' : 'Regular'}`,
      `Top Recurring Symptoms:`,
      ...(patterns.length > 0
        ? patterns.map((p) => `- ${p.symptom}: logged ${p.count}x`)
        : ['- No recurring symptoms logged yet']),
    ].join('\n');
  }
}

export const womensHealthEngine = new WomensHealthEngine();
