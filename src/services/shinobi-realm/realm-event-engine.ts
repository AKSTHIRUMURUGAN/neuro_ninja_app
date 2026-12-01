import { getDatabase } from '../database/database';
import type { ActionSource } from '../villains/villain-types';
import type { CombatEventResult } from '../gamification/gamification-types';
import type { GameActionEvent, GameActionSource, RealmDomain } from './realm-types';

export interface EmitGameActionInput {
  /** Stable idempotency/deduplication key, e.g. `pomodoro:${sessionId}`. */
  dedupeKey?: string;
  source: GameActionSource;
  sourceEntityId?: string;
  actionKey: string;
  actionLabel: string;
  baseAmount: number;
  domain?: RealmDomain;
  verification?: 'system' | 'self' | 'peer' | 'server';
  /** Privacy-safe numeric/boolean/enum metadata only — never include private task/habit/health/finance text. */
  metadata?: Record<string, string | number | boolean>;
}

export interface EmitGameActionResult {
  deduplicated: boolean;
  eventId: string;
  combatResult: CombatEventResult | null;
}

function mapToEngineActionSource(source: GameActionSource): ActionSource {
  switch (source) {
    case 'habit':
      return 'habit';
    case 'task':
    case 'finance':
      return 'task';
    case 'pomodoro':
      return 'pomodoro';
    case 'brain_game':
      return 'brain_game';
    case 'vitality_log':
      return 'vitality_log';
    case 'mindful_gate':
      return 'mindful_gate';
    case 'verification':
      return 'habit';
    default:
      return 'task';
  }
}

function generateEventId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `evt_${Date.now().toString(36)}_${rand}`;
}

class RealmEventEngine {
  /**
   * Single canonical entry point for real-life gamification actions.
   * Deduplicates locally via `realm_action_events.dedupe_key` and delegates
   * reward & villain progression exclusively to `unifiedGamificationEngine`.
   */
  async emitAction(input: EmitGameActionInput): Promise<EmitGameActionResult> {
    const db = await getDatabase();
    const now = new Date().toISOString();

    if (input.dedupeKey) {
      const existing = await db.getFirstAsync<{ event_id: string }>(
        'SELECT event_id FROM realm_action_events WHERE dedupe_key = ? LIMIT 1',
        [input.dedupeKey]
      );
      if (existing) {
        return {
          deduplicated: true,
          eventId: existing.event_id,
          combatResult: null,
        };
      }
    }

    const eventId = generateEventId();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const event: GameActionEvent = {
      eventId,
      userId: 'local_user',
      source: input.source,
      sourceEntityId: input.sourceEntityId,
      actionKey: input.actionKey,
      occurredAt: now,
      timezone,
      domain: input.domain,
      baseValue: input.baseAmount,
      verification: input.verification ?? 'system',
      metadata: input.metadata,
      schemaVersion: 1,
    };

    try {
      await db.runAsync(
        `INSERT INTO realm_action_events (
           event_id, dedupe_key, source, source_entity_id, action_key, occurred_at,
           domain, base_value, verification, payload_json, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          event.eventId,
          input.dedupeKey ?? null,
          event.source,
          event.sourceEntityId ?? null,
          event.actionKey,
          event.occurredAt,
          event.domain ?? null,
          event.baseValue ?? null,
          event.verification,
          JSON.stringify(event),
          now,
        ]
      );
    } catch (err) {
      // Unique constraint race on dedupe_key
      if (input.dedupeKey) {
        const existing = await db.getFirstAsync<{ event_id: string }>(
          'SELECT event_id FROM realm_action_events WHERE dedupe_key = ? LIMIT 1',
          [input.dedupeKey]
        );
        if (existing) {
          return {
            deduplicated: true,
            eventId: existing.event_id,
            combatResult: null,
          };
        }
      }
      throw err;
    }

    const { unifiedGamificationEngine } = await import('../gamification/unified-gamification-engine');
    const engineSource = mapToEngineActionSource(input.source);
    const combatResult = await unifiedGamificationEngine.dealActionDamage(
      engineSource,
      input.baseAmount,
      input.actionLabel
    );

    return {
      deduplicated: false,
      eventId,
      combatResult,
    };
  }

  async getPendingEvents(limit: number = 50): Promise<GameActionEvent[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ payload_json: string }>(
      `SELECT payload_json FROM realm_action_events
       WHERE status = 'pending'
       ORDER BY created_at ASC
       LIMIT ?`,
      [limit]
    );
    return rows.map((r) => JSON.parse(r.payload_json) as GameActionEvent);
  }

  async markEventsSynced(
    results: { eventId: string; status: 'synced' | 'rejected'; receipt?: unknown }[]
  ): Promise<void> {
    if (results.length === 0) return;
    const db = await getDatabase();
    for (const item of results) {
      await db.runAsync(
        `UPDATE realm_action_events
         SET status = ?, server_receipt_json = ?
         WHERE event_id = ?`,
        [item.status, item.receipt ? JSON.stringify(item.receipt) : null, item.eventId]
      );
    }
  }
}

export const realmEventEngine = new RealmEventEngine();
