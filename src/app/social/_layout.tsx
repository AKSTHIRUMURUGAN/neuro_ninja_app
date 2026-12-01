import { Stack } from 'expo-router';
import React from 'react';
import { NinjaPalette } from '@/constants/theme';

export default function SocialLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: NinjaPalette.bg },
      }}
    />
  );
}
