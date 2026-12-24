import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Consolidated into My Village (/realm/land) — single source of truth for buildings & defense.
 */
export default function CastleRedirectScreen() {
  return <Redirect href={'/realm/land' as any} />;
}
