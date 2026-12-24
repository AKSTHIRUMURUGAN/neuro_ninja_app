import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Consolidated into unified Quests & Arenas (/lifeos/challenges).
 */
export default function ChallengesTabRedirectScreen() {
  return <Redirect href={'/lifeos/challenges' as any} />;
}
