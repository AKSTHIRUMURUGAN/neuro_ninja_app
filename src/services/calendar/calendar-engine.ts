import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase, generateUuid, getLocalTimezoneId, getLifeOSState, setLifeOSState } from '../database/database';
import { getAllTasks, type LifeOSTask } from '../tasks/task-engine';
import { cancelMascotPopup, scheduleMascotPopup } from '../ai/mascot-scheduler';

export type CalendarEventType = 'meeting' | 'focus' | 'task' | 'appointment' | 'personal' | 'break';
export type CalendarRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface CalendarBlockMeta {
  icon?: string;
  category?: string;
  mascotAlertMinutes?: number; // -1 = off, 0 = at start, 5 = 5m before, 10 = 10m before
  focusShieldEnabled?: boolean;
  eventType?: CalendarEventType;
  flexibility?: 'locked' | 'flexible';
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  meetingLink?: string;
  location?: string;
  attendees?: string[];
  recurrence?: CalendarRecurrence;
}

export interface CalendarBlock extends CalendarBlockMeta {
  blockId: string;
  taskId?: string | null;
  title: string;
  notes?: string | null;
  startAtUtc: string;
  endAtUtc: string;
  timezoneId: string;
  color: string;
  source: 'manual' | 'task_link' | 'ai_approved' | 'external_readonly';
  externalEventRef?: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface FreeTimeGap {
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
}

export interface DailyCapacitySummary {
  plannedMinutes: number;
  completedMinutes: number;
  totalBlocks: number;
  completedBlocks: number;
  freeMinutes: number;
}

export interface ProposedScheduleBlock {
  proposalId: string;
  taskId: string;
  title: string;
  startAtUtc: string;
  endAtUtc: string;
  rationale: string;
  confidence: 'high' | 'medium';
  conflicts: CalendarBlock[];
}

export interface ExternalCalendarState {
  connected: boolean;
  readGranted: boolean;
  writeGranted: boolean;
  selectedCalendarIds: string[];
  lastSyncedAt?: string;
}

const EXTERNAL_STATE_KEY = 'external_calendar_connection';
const BLOCK_META_STORAGE_KEY = '@neuroninja_calendar_block_meta_v1';

async function getBlockMetaMap(): Promise<Record<string, CalendarBlockMeta>> {
  try {
    const raw = await AsyncStorage.getItem(BLOCK_META_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function setBlockMeta(blockId: string, meta: CalendarBlockMeta): Promise<void> {
  const map = await getBlockMetaMap();
  map[blockId] = { ...map[blockId], ...meta };
  await AsyncStorage.setItem(BLOCK_META_STORAGE_KEY, JSON.stringify(map));
}

async function removeBlockMeta(blockId: string): Promise<void> {
  const map = await getBlockMetaMap();
  if (map[blockId]) {
    delete map[blockId];
    await AsyncStorage.setItem(BLOCK_META_STORAGE_KEY, JSON.stringify(map));
  }
}

async function scheduleBlockMascotAlert(block: CalendarBlock): Promise<void> {
  const mins = block.mascotAlertMinutes;
  await cancelMascotPopup(`blk_${block.blockId}`).catch(() => {});
  if (mins === undefined || mins < 0 || block.status !== 'scheduled') return;
  const triggerAt = new Date(new Date(block.startAtUtc).getTime() - mins * 60_000);
  if (triggerAt.getTime() <= Date.now() + 5000) return;
  const lead = mins === 0 ? 'starting now' : `starting in ${mins} min`;
  await scheduleMascotPopup({
    id: `blk_${block.blockId}`,
    triggerAt,
    title: block.title,
    customMessage: `Time Block "${block.title}" is ${lead}. Lock in!`,
    route: '/lifeos/calendar',
  }).catch(() => {});
}

interface RawBlockRow {
  block_id: string;
  task_id: string | null;
  title: string;
  notes: string | null;
  start_at_utc: string;
  end_at_utc: string;
  timezone_id: string;
  color: string;
  source: string;
  external_event_ref: string | null;
  status: string;
}

function mapBlock(r: RawBlockRow): CalendarBlock {
  return {
    blockId: r.block_id,
    taskId: r.task_id,
    title: r.title,
    notes: r.notes,
    startAtUtc: r.start_at_utc,
    endAtUtc: r.end_at_utc,
    timezoneId: r.timezone_id,
    color: r.color,
    source: r.source as CalendarBlock['source'],
    externalEventRef: r.external_event_ref,
    status: r.status as CalendarBlock['status'],
  };
}

export async function getBlocksInRange(startUtcIso: string, endUtcIso: string): Promise<CalendarBlock[]> {
  const db = await getDatabase();
  const [rows, metaMap] = await Promise.all([
    db.getAllAsync<RawBlockRow>(
      `SELECT * FROM calendar_blocks
       WHERE status != 'cancelled'
         AND end_at_utc > ?
         AND start_at_utc < ?
       ORDER BY start_at_utc ASC`,
      startUtcIso,
      endUtcIso
    ),
    getBlockMetaMap(),
  ]);
  return rows.map((r) => ({ ...mapBlock(r), ...(metaMap[r.block_id] ?? {}) }));
}

export async function getBlocksForDay(date: Date): Promise<CalendarBlock[]> {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
  return getBlocksInRange(start.toISOString(), end.toISOString());
}

export async function getNextUpcomingBlock(now: Date = new Date()): Promise<CalendarBlock | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<RawBlockRow>(
    `SELECT * FROM calendar_blocks
     WHERE status = 'scheduled' AND end_at_utc >= ?
     ORDER BY start_at_utc ASC LIMIT 1`,
    now.toISOString()
  );
  return row ? mapBlock(row) : null;
}

export async function detectConflicts(
  startUtcIso: string,
  endUtcIso: string,
  excludeBlockId?: string
): Promise<CalendarBlock[]> {
  const overlapping = await getBlocksInRange(startUtcIso, endUtcIso);
  return overlapping.filter((b) => b.blockId !== excludeBlockId);
}

export async function createCalendarBlock(input: {
  title: string;
  notes?: string;
  startDate: Date;
  endDate: Date;
  taskId?: string | null;
  color?: string;
  source?: CalendarBlock['source'];
  icon?: string;
  category?: string;
  mascotAlertMinutes?: number;
  focusShieldEnabled?: boolean;
  eventType?: CalendarEventType;
  flexibility?: 'locked' | 'flexible';
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  meetingLink?: string;
  location?: string;
  attendees?: string[];
  recurrence?: CalendarRecurrence;
}): Promise<CalendarBlock> {
  const db = await getDatabase();
  const blockId = generateUuid('blk');
  const tz = getLocalTimezoneId();
  const startIso = input.startDate.toISOString();
  const endIso = input.endDate.toISOString();

  await db.runAsync(
    `INSERT INTO calendar_blocks (
       block_id, task_id, title, notes, start_at_utc, end_at_utc,
       timezone_id, color, source, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
    blockId,
    input.taskId ?? null,
    input.title.trim(),
    input.notes ?? null,
    startIso,
    endIso,
    tz,
    input.color ?? '#10B981',
    input.source ?? 'manual'
  );

  const meta: CalendarBlockMeta = {
    icon: input.icon ?? (input.eventType === 'meeting' ? 'videocam-outline' : 'time-outline'),
    category: input.category ?? (input.eventType === 'meeting' ? 'meeting' : 'deep_work'),
    mascotAlertMinutes: input.mascotAlertMinutes ?? 5,
    focusShieldEnabled: input.focusShieldEnabled ?? false,
    eventType: input.eventType ?? 'focus',
    flexibility: input.flexibility ?? (input.eventType === 'meeting' ? 'locked' : 'flexible'),
    bufferBeforeMinutes: input.bufferBeforeMinutes ?? 0,
    bufferAfterMinutes: input.bufferAfterMinutes ?? 0,
    meetingLink: input.meetingLink?.trim() || undefined,
    location: input.location?.trim() || undefined,
    attendees: input.attendees?.filter(Boolean),
    recurrence: input.recurrence ?? 'none',
  };
  await setBlockMeta(blockId, meta);

  const created: CalendarBlock = {
    blockId,
    taskId: input.taskId ?? null,
    title: input.title.trim(),
    notes: input.notes ?? null,
    startAtUtc: startIso,
    endAtUtc: endIso,
    timezoneId: tz,
    color: input.color ?? '#10B981',
    source: input.source ?? 'manual',
    status: 'scheduled',
    ...meta,
  };
  await scheduleBlockMascotAlert(created);
  return created;
}

export async function updateCalendarBlock(
  blockId: string,
  patch: {
    title?: string;
    notes?: string | null;
    startDate?: Date;
    endDate?: Date;
    color?: string;
    taskId?: string | null;
    icon?: string;
    category?: string;
    mascotAlertMinutes?: number;
    focusShieldEnabled?: boolean;
    eventType?: CalendarEventType;
    flexibility?: 'locked' | 'flexible';
    bufferBeforeMinutes?: number;
    bufferAfterMinutes?: number;
    meetingLink?: string;
    location?: string;
    attendees?: string[];
    recurrence?: CalendarRecurrence;
  }
): Promise<void> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<RawBlockRow>(
    'SELECT * FROM calendar_blocks WHERE block_id = ?',
    blockId
  );
  if (!existing) return;

  const nextTitle = patch.title !== undefined ? patch.title.trim() : existing.title;
  const nextNotes = patch.notes !== undefined ? patch.notes : existing.notes;
  const nextStart = patch.startDate ? patch.startDate.toISOString() : existing.start_at_utc;
  const nextEnd = patch.endDate ? patch.endDate.toISOString() : existing.end_at_utc;
  const nextColor = patch.color ?? existing.color;
  const nextTaskId = patch.taskId !== undefined ? patch.taskId : existing.task_id;

  await db.runAsync(
    `UPDATE calendar_blocks
     SET title = ?, notes = ?, start_at_utc = ?, end_at_utc = ?, color = ?, task_id = ?
     WHERE block_id = ?`,
    nextTitle,
    nextNotes,
    nextStart,
    nextEnd,
    nextColor,
    nextTaskId,
    blockId
  );

  const metaPatch: CalendarBlockMeta = {};
  if (patch.icon !== undefined) metaPatch.icon = patch.icon;
  if (patch.category !== undefined) metaPatch.category = patch.category;
  if (patch.mascotAlertMinutes !== undefined) metaPatch.mascotAlertMinutes = patch.mascotAlertMinutes;
  if (patch.focusShieldEnabled !== undefined) metaPatch.focusShieldEnabled = patch.focusShieldEnabled;
  if (patch.eventType !== undefined) metaPatch.eventType = patch.eventType;
  if (patch.flexibility !== undefined) metaPatch.flexibility = patch.flexibility;
  if (patch.bufferBeforeMinutes !== undefined) metaPatch.bufferBeforeMinutes = patch.bufferBeforeMinutes;
  if (patch.bufferAfterMinutes !== undefined) metaPatch.bufferAfterMinutes = patch.bufferAfterMinutes;
  if (patch.meetingLink !== undefined) metaPatch.meetingLink = patch.meetingLink.trim() || undefined;
  if (patch.location !== undefined) metaPatch.location = patch.location.trim() || undefined;
  if (patch.attendees !== undefined) metaPatch.attendees = patch.attendees.filter(Boolean);
  if (patch.recurrence !== undefined) metaPatch.recurrence = patch.recurrence;
  if (Object.keys(metaPatch).length > 0) {
    await setBlockMeta(blockId, metaPatch);
  }
  const metaMap = await getBlockMetaMap();
  await scheduleBlockMascotAlert({
    ...mapBlock(existing),
    title: nextTitle,
    notes: nextNotes,
    startAtUtc: nextStart,
    endAtUtc: nextEnd,
    color: nextColor,
    taskId: nextTaskId,
    ...(metaMap[blockId] ?? {}),
  });
}

export async function toggleCalendarBlockComplete(blockId: string): Promise<'scheduled' | 'completed'> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<RawBlockRow>(
    'SELECT * FROM calendar_blocks WHERE block_id = ?',
    blockId
  );
  const nextStatus: 'scheduled' | 'completed' =
    existing?.status === 'completed' ? 'scheduled' : 'completed';
  await db.runAsync('UPDATE calendar_blocks SET status = ? WHERE block_id = ?', nextStatus, blockId);
  if (nextStatus === 'completed') {
    await cancelMascotPopup(`blk_${blockId}`).catch(() => {});
  }
  return nextStatus;
}

export async function findFreeGapsForDay(
  date: Date,
  dayStartHour = 6,
  dayEndHour = 23
): Promise<FreeTimeGap[]> {
  const blocks = await getBlocksForDay(date);
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), dayStartHour, 0, 0, 0).getTime();
  const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate(), dayEndHour, 0, 0, 0).getTime();

  const intervals = blocks
    .map((b) => ({
      start: Math.max(dayStart, new Date(b.startAtUtc).getTime()),
      end: Math.min(dayEnd, new Date(b.endAtUtc).getTime()),
    }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  const gaps: FreeTimeGap[] = [];
  let cursor = dayStart;
  for (const iv of intervals) {
    if (iv.start - cursor >= 20 * 60_000) {
      gaps.push({
        startAtUtc: new Date(cursor).toISOString(),
        endAtUtc: new Date(iv.start).toISOString(),
        durationMinutes: Math.round((iv.start - cursor) / 60_000),
      });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (dayEnd - cursor >= 20 * 60_000) {
    gaps.push({
      startAtUtc: new Date(cursor).toISOString(),
      endAtUtc: new Date(dayEnd).toISOString(),
      durationMinutes: Math.round((dayEnd - cursor) / 60_000),
    });
  }
  return gaps;
}

export async function findNextFreeSlot(
  date: Date,
  preferredStart: Date,
  durationMinutes: number
): Promise<{ startDate: Date; endDate: Date } | null> {
  const gaps = await findFreeGapsForDay(date, 6, 23);
  const prefMs = preferredStart.getTime();
  const durMs = durationMinutes * 60_000;
  for (const g of gaps) {
    const gs = new Date(g.startAtUtc).getTime();
    const ge = new Date(g.endAtUtc).getTime();
    const candidateStart = Math.max(gs, prefMs);
    if (ge - candidateStart >= durMs) {
      return {
        startDate: new Date(candidateStart),
        endDate: new Date(candidateStart + durMs),
      };
    }
  }
  for (const g of gaps) {
    if (g.durationMinutes >= durationMinutes) {
      const startDate = new Date(g.startAtUtc);
      return { startDate, endDate: new Date(startDate.getTime() + durMs) };
    }
  }
  return null;
}

export async function getDailyCapacitySummary(date: Date): Promise<DailyCapacitySummary> {
  const blocks = await getBlocksForDay(date);
  let plannedMinutes = 0;
  let completedMinutes = 0;
  let completedBlocks = 0;
  for (const b of blocks) {
    const mins = Math.max(
      0,
      Math.round((new Date(b.endAtUtc).getTime() - new Date(b.startAtUtc).getTime()) / 60_000)
    );
    plannedMinutes += mins;
    if (b.status === 'completed') {
      completedMinutes += mins;
      completedBlocks += 1;
    }
  }
  const totalDayMinutes = (23 - 6) * 60;
  return {
    plannedMinutes,
    completedMinutes,
    totalBlocks: blocks.length,
    completedBlocks,
    freeMinutes: Math.max(0, totalDayMinutes - plannedMinutes),
  };
}

export async function updateCalendarBlockTime(
  blockId: string,
  startDate: Date,
  endDate: Date
): Promise<void> {
  await updateCalendarBlock(blockId, { startDate, endDate });
}

export async function deleteCalendarBlock(blockId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM calendar_blocks WHERE block_id = ?', blockId);
  await removeBlockMeta(blockId);
  await cancelMascotPopup(`blk_${blockId}`).catch(() => {});
}

/**
 * Finds overlapping blocks for a day and shifts ONLY `flexible` blocks to the next clean slot,
 * leaving `locked` meetings/appointments untouched.
 */
export async function autoResolveDayConflicts(
  date: Date
): Promise<{ movedCount: number; movedTitles: string[] }> {
  const blocks = await getBlocksForDay(date);
  const active = blocks
    .filter((b) => b.status === 'scheduled' && b.source !== 'external_readonly')
    .sort((a, b) => new Date(a.startAtUtc).getTime() - new Date(b.startAtUtc).getTime());

  const movedTitles: string[] = [];
  const fixedEndById = new Map<string, number>();

  for (let i = 0; i < active.length; i++) {
    const cur = active[i];
    const curStart = new Date(cur.startAtUtc).getTime();
    const curEnd = new Date(cur.endAtUtc).getTime();
    const durMs = Math.max(15 * 60_000, curEnd - curStart);

    // Check overlap with earlier blocks
    let conflictEnd = 0;
    for (let j = 0; j < i; j++) {
      const prev = active[j];
      const prevStart = new Date(prev.startAtUtc).getTime();
      const prevEnd = fixedEndById.get(prev.blockId) ?? new Date(prev.endAtUtc).getTime();
      if (prevEnd > curStart && prevStart < curEnd) {
        conflictEnd = Math.max(conflictEnd, prevEnd);
      }
    }

    if (conflictEnd > 0 && cur.flexibility !== 'locked') {
      const nextStart = new Date(Math.ceil((conflictEnd + 5 * 60_000) / (15 * 60_000)) * (15 * 60_000));
      const nextEnd = new Date(nextStart.getTime() + durMs);
      await updateCalendarBlock(cur.blockId, { startDate: nextStart, endDate: nextEnd });
      fixedEndById.set(cur.blockId, nextEnd.getTime());
      movedTitles.push(cur.title);
    } else {
      fixedEndById.set(cur.blockId, curEnd);
    }
  }

  return { movedCount: movedTitles.length, movedTitles };
}

/**
 * Generates reviewable AI/heuristic schedule drafts for unscheduled today/urgent tasks
 * inside free working-hour gaps (default 08:00 - 20:00). Never persists anything without
 * explicit user approval per FR-225.
 */
export async function generatePlanMyDayProposals(
  date: Date,
  workingStartHour: number = 8,
  workingEndHour: number = 21
): Promise<ProposedScheduleBlock[]> {
  const existingBlocks = await getBlocksForDay(date);
  const allTasks = await getAllTasks();
  const scheduledTaskIds = new Set(existingBlocks.map((b) => b.taskId).filter(Boolean));

  const priorityRank: Record<LifeOSTask['priority'], number> = {
    urgent: 0,
    high: 1,
    normal: 2,
    low: 3,
  };

  const candidates = allTasks
    .filter(
      (t) =>
        t.status !== 'completed' &&
        t.status !== 'cancelled' &&
        !scheduledTaskIds.has(t.taskId)
    )
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority])
    .slice(0, 6);

  const proposals: ProposedScheduleBlock[] = [];
  let cursorMs = Math.max(
    Date.now() + 5 * 60000,
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), workingStartHour, 0, 0).getTime()
  );
  const endWindowMs = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    workingEndHour,
    0,
    0
  ).getTime();

  // Round cursor up to next 15m boundary
  const fifteenMin = 15 * 60000;
  cursorMs = Math.ceil(cursorMs / fifteenMin) * fifteenMin;

  for (const task of candidates) {
    const durMin = task.estimatedMinutes && task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
    const durMs = durMin * 60000;

    // Advance cursor past conflicting blocks until a clean slot is found
    let placed = false;
    let attempts = 0;
    while (cursorMs + durMs <= endWindowMs && attempts < 24) {
      attempts++;
      const slotEnd = cursorMs + durMs;
      const conflicts = existingBlocks.filter((b) => {
        const bStart = new Date(b.startAtUtc).getTime();
        const bEnd = new Date(b.endAtUtc).getTime();
        return bEnd > cursorMs && bStart < slotEnd;
      });
      if (conflicts.length === 0) {
        const startIso = new Date(cursorMs).toISOString();
        const endIso = new Date(slotEnd).toISOString();
        proposals.push({
          proposalId: generateUuid('prop'),
          taskId: task.taskId,
          title: task.title,
          startAtUtc: startIso,
          endAtUtc: endIso,
          rationale: `${task.priority.toUpperCase()} priority · ${durMin}m open window`,
          confidence: task.estimatedMinutes ? 'high' : 'medium',
          conflicts: [],
        });
        cursorMs = slotEnd + fifteenMin;
        placed = true;
        break;
      } else {
        const latestConflictEnd = Math.max(...conflicts.map((c) => new Date(c.endAtUtc).getTime()));
        cursorMs = Math.ceil((latestConflictEnd + 5 * 60000) / fifteenMin) * fifteenMin;
      }
    }
    if (!placed) break;
  }

  return proposals;
}

export async function getExternalCalendarState(): Promise<ExternalCalendarState> {
  return getLifeOSState<ExternalCalendarState>(EXTERNAL_STATE_KEY, {
    connected: false,
    readGranted: false,
    writeGranted: false,
    selectedCalendarIds: [],
  });
}

export async function connectReadOnlyExternalCalendar(): Promise<{
  state: ExternalCalendarState;
  importedCount: number;
}> {
  if (Platform.OS === 'web') {
    const state: ExternalCalendarState = {
      connected: false,
      readGranted: false,
      writeGranted: false,
      selectedCalendarIds: [],
    };
    return { state, importedCount: 0 };
  }

  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== 'granted') {
    const denied: ExternalCalendarState = {
      connected: false,
      readGranted: false,
      writeGranted: false,
      selectedCalendarIds: [],
    };
    await setLifeOSState(EXTERNAL_STATE_KEY, denied);
    return { state: denied, importedCount: 0 };
  }

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const selectedIds = calendars.slice(0, 5).map((c) => c.id);
  const start = new Date();
  start.setDate(start.getDate() - 1);
  const end = new Date();
  end.setDate(end.getDate() + 14);

  let importedCount = 0;
  if (selectedIds.length > 0) {
    const db = await getDatabase();
    const tz = getLocalTimezoneId();
    for (const cal of calendars.slice(0, 5)) {
      const events = await cal.listEvents(start, end);
      for (const ev of events.slice(0, 40)) {
        const extRef = `oscal_${cal.id}_${ev.id}`;
        const existing = await db.getFirstAsync<{ block_id: string }>(
          'SELECT block_id FROM calendar_blocks WHERE external_event_ref = ?',
          extRef
        );
        if (!existing && ev.startDate && ev.endDate) {
          await db.runAsync(
            `INSERT INTO calendar_blocks (
               block_id, title, notes, start_at_utc, end_at_utc,
               timezone_id, color, source, external_event_ref, status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 'external_readonly', ?, 'scheduled')`,
            generateUuid('extblk'),
            ev.title || 'External Event',
            ev.location || null,
            new Date(ev.startDate).toISOString(),
            new Date(ev.endDate).toISOString(),
            tz,
            '#60A5FA',
            extRef
          );
          importedCount++;
        }
      }
    }
  }

  const state: ExternalCalendarState = {
    connected: true,
    readGranted: true,
    writeGranted: false,
    selectedCalendarIds: selectedIds,
    lastSyncedAt: new Date().toISOString(),
  };
  await setLifeOSState(EXTERNAL_STATE_KEY, state);
  return { state, importedCount };
}

export async function disconnectExternalCalendar(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM calendar_blocks WHERE source = 'external_readonly'");
  await setLifeOSState(EXTERNAL_STATE_KEY, {
    connected: false,
    readGranted: false,
    writeGranted: false,
    selectedCalendarIds: [],
  });
}

export async function exportBlockToExternalCalendar(
  block: CalendarBlock
): Promise<{ success: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return { success: false, message: 'OS calendar export is unavailable on web.' };
  }
  const { status } = await Calendar.requestCalendarPermissions(false);
  if (status !== 'granted') {
    return { success: false, message: 'Full calendar write permission was not granted.' };
  }
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((c) => c.allowsModifications) ?? calendars[0];
  if (!writable) {
    return { success: false, message: 'No writable calendar account found on device.' };
  }
  await writable.createEvent({
    title: block.title,
    notes: block.notes ?? 'Created in NeuroNinja LifeOS',
    startDate: new Date(block.startAtUtc),
    endDate: new Date(block.endAtUtc),
    timeZone: block.timezoneId || getLocalTimezoneId(),
  });
  const cur = await getExternalCalendarState();
  await setLifeOSState(EXTERNAL_STATE_KEY, { ...cur, writeGranted: true });
  return { success: true, message: `Exported "${block.title}" to "${writable.title}".` };
}
