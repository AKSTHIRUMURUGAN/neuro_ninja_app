import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COZY_MS } from '../../constants/motion';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import type { FinanceTransaction } from '../../services/finance/finance-types';

interface CozyExpenseReceiptCardProps {
  latest?: FinanceTransaction;
  currencySymbol: string;
}

export function CozyExpenseReceiptCard({
  latest,
  currencySymbol,
}: CozyExpenseReceiptCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [printAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!latest?.id) return;
    printAnim.setValue(0);
    Animated.timing(printAnim, {
      toValue: 1,
      duration: COZY_MS.card,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [latest?.id, printAnim]);

  if (!latest) return null;

  return (
    <View style={styles.slotWrap}>
      <View style={styles.printerSlot} />
      <Animated.View
        style={[
          styles.receipt,
          {
            opacity: printAnim,
            transform: [
              {
                translateY: printAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-18, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.badge}>
            <Ionicons name="receipt-outline" size={13} color={theme.primary} />
            <Text style={styles.kicker}>LATEST RECEIPT</Text>
          </View>
          <Text style={styles.dateText}>{latest.date?.slice(0, 10) || 'Today'}</Text>
        </View>
        <View style={styles.dashedLine} />
        <View style={styles.bodyRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {latest.description || latest.merchantName || latest.category || 'Expense'}
            </Text>
            <Text style={styles.cat}>{latest.category || 'General'}</Text>
          </View>
          <Text style={styles.amount}>
            {latest.type === 'income' ? '+' : '-'}
            {currencySymbol}
            {Math.abs(latest.amount).toLocaleString()}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    slotWrap: { paddingHorizontal: 16, marginBottom: 10 },
    printerSlot: {
      height: 5,
      marginHorizontal: 14,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
    },
    receipt: {
      marginTop: -2,
      borderBottomLeftRadius: 14,
      borderBottomRightRadius: 14,
      borderTopLeftRadius: 4,
      borderTopRightRadius: 4,
      padding: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 6,
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: theme.primary },
    dateText: { fontSize: 10.5, fontWeight: '600', color: theme.textMuted },
    dashedLine: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: theme.cardBorder },
    bodyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    title: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    cat: { fontSize: 11, color: theme.textSecondary },
    amount: { fontSize: 15, fontWeight: '900', color: theme.textPrimary },
  });
