import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyBookshelf } from '../../../features/library/CozyBookshelf';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import type { NinjaThemeTokens } from '../../../constants/theme';

export default function CozyLibraryScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Reading Library</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <CozyBookshelf />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    scroll: { padding: 16, paddingBottom: 40 },
  });
