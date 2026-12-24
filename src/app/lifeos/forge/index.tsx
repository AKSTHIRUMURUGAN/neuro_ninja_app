import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Consolidated into unified Armory & Forge (/realm/armory) — Weapons, Chests & Craft.
 */
export default function ForgeRedirectScreen() {
  return <Redirect href={'/realm/armory' as any} />;
}
