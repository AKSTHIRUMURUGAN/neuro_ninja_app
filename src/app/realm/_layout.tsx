import { Stack } from 'expo-router';
import React from 'react';
import { NinjaPalette } from '@/constants/theme';

export default function RealmLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: NinjaPalette.bg },
      }}
    />
  );
}
