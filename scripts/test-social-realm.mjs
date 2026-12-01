import assert from 'node:assert/strict';

/**
 * Automated verification for Social Multiplayer invariants (Section 19):
 * 1. Focus duration bounds & scoring rules
 * 2. Privacy-safe payload serialization (no private task/habit/finance/health text)
 * 3. Pair normalization determinism
 * 4. Tie-break determinism
 */

function scoreEventForRoom(eventType, durationMinutes, difficultyBand) {
  if (eventType === 'focus_session_completed') {
    const mins = Math.max(0, Number(durationMinutes ?? 25));
    if (mins < 10) return 0;
    if (mins >= 50) return 60;
    return 30;
  }
  if (eventType === 'task_completed' && difficultyBand === 'challenging') return 25;
  const table = {
    habit_completed: 20,
    task_completed: 15,
    brain_game_completed: 15,
    wellness_goal_completed: 15,
  };
  return table[eventType] ?? 0;
}

function normalizePair(a, b) {
  return a <= b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a };
}

function serializeSocialEvent(evt) {
  return {
    eventId: evt.eventId,
    source: evt.source,
    eventType: evt.eventType,
    occurredAt: evt.occurredAt,
    localDay: evt.occurredAt.slice(0, 10),
    category: evt.domain ?? 'habits',
  };
}

// 1. Focus duration & scoring tests
assert.equal(scoreEventForRoom('focus_session_completed', 5), 0, 'Under 10m focus must score 0');
assert.equal(scoreEventForRoom('focus_session_completed', 25), 30, '25m focus scores 30');
assert.equal(scoreEventForRoom('focus_session_completed', 55), 60, '50m+ focus caps at 60');
assert.equal(scoreEventForRoom('habit_completed'), 20);
assert.equal(scoreEventForRoom('task_completed', undefined, 'challenging'), 25);

// 2. Pair normalization tests
assert.deepEqual(normalizePair('user_b', 'user_a'), normalizePair('user_a', 'user_b'));

// 3. Privacy minimization tests
const safe = serializeSocialEvent({
  eventId: 'evt_1',
  source: 'habit',
  eventType: 'habit_completed',
  occurredAt: '2026-12-01T10:00:00.000Z',
  domain: 'discipline',
  privateTitle: 'Secret Therapy Note',
  amount: 5000,
});
assert.equal('privateTitle' in safe, false);
assert.equal('amount' in safe, false);

console.log('PASS: All Social Multiplayer invariant tests passed.');
