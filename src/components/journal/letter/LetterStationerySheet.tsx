import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  addDaysIso,
  buildUnlockIso,
  formatUnlockDisplay,
  LETTER_FONTS,
  PAPER_PALETTES,
  SEAL_EMBLEMS,
  SEAL_PALETTES,
  type LetterFont,
  type LetterLockMode,
  type PaperStyle,
  type SealColor,
  type SealEmblem,
} from '../../../types/future-letter';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { WaxSealSvg } from './WaxSealSvg';
import { LetterUnlockPickerModal } from './LetterUnlockPickerModal';

interface LetterStationerySheetProps {
  title: string;
  salutation: string;
  body: string;
  signOff: string;
  lockMode: LetterLockMode;
  unlockDate: string;
  unlockAt: string | null;
  paperStyle: PaperStyle;
  sealColor: SealColor;
  sealEmblem: SealEmblem;
  fontStyle: LetterFont;
  ruledPaper: boolean;
  onChangeTitle: (v: string) => void;
  onChangeSalutation: (v: string) => void;
  onChangeBody: (v: string) => void;
  onChangeSignOff: (v: string) => void;
  onChangeLockMode: (v: LetterLockMode) => void;
  onChangeUnlock: (dateIso: string, unlockAtIso: string) => void;
  onChangePaperStyle: (v: PaperStyle) => void;
  onChangeSealColor: (v: SealColor) => void;
  onChangeSealEmblem: (v: SealEmblem) => void;
  onChangeFontStyle: (v: LetterFont) => void;
  onChangeRuledPaper: (v: boolean) => void;
  onSeal: () => void;
}

const RULE_LINES = Array.from({ length: 7 });

export function LetterStationerySheet({
  title,
  salutation,
  body,
  signOff,
  lockMode,
  unlockDate,
  unlockAt,
  paperStyle,
  sealColor,
  sealEmblem,
  fontStyle,
  ruledPaper,
  onChangeTitle,
  onChangeSalutation,
  onChangeBody,
  onChangeSignOff,
  onChangeLockMode,
  onChangeUnlock,
  onChangePaperStyle,
  onChangeSealColor,
  onChangeSealEmblem,
  onChangeFontStyle,
  onChangeRuledPaper,
  onSeal,
}: LetterStationerySheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [pickerVisible, setPickerVisible] = useState(false);

  const paper = PAPER_PALETTES[paperStyle];
  const seal = SEAL_PALETTES[sealColor];
  const fontMeta = LETTER_FONTS[fontStyle];

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const presets = [
    { label: '1 Week', date: addDaysIso(7) },
    { label: '1 Month', date: addDaysIso(30) },
    { label: '6 Months', date: addDaysIso(180) },
    { label: '1 Year', date: addDaysIso(365) },
  ];

  const currentUnlockDt = unlockAt ? new Date(unlockAt) : null;
  const initHour = currentUnlockDt && !Number.isNaN(currentUnlockDt.getTime()) ? currentUnlockDt.getHours() : 9;
  const initMin = currentUnlockDt && !Number.isNaN(currentUnlockDt.getTime()) ? currentUnlockDt.getMinutes() : 0;
  const deliveryDisplay = formatUnlockDisplay({ lockMode, unlockAt, unlockDate });

  return (
    <View style={styles.outer}>
      {/* Laid-Paper Stationery Sheet */}
      <View
        style={[
          styles.paperCard,
          {
            backgroundColor: paper.bg,
            borderColor: paper.border,
          },
        ]}
      >
        {/* Top Postmark Cancellation & Perforated Stamp */}
        <View style={styles.paperHeader}>
          <View style={styles.postmarkRow}>
            <Svg width={36} height={36} viewBox="0 0 40 40">
              <Circle cx="20" cy="20" r="16" stroke={paper.mutedInk} strokeWidth="1" fill="none" opacity={0.55} />
              <Circle cx="20" cy="20" r="11" stroke={paper.mutedInk} strokeWidth="0.8" fill="none" opacity={0.45} />
              <Path d="M26 14 Q33 12 39 15 M26 20 Q33 18 39 21 M26 26 Q33 24 39 27" stroke={paper.mutedInk} strokeWidth="0.9" fill="none" opacity={0.45} />
            </Svg>
            <View style={styles.postmark}>
              <Text style={[styles.postmarkKicker, { color: paper.mutedInk }]}>
                {lockMode === 'none' ? 'KEEPSAKE LETTER' : 'FUTURE POST · TIME CAPSULE'}
              </Text>
              <Text style={[styles.postmarkDate, { color: paper.ink, fontFamily: fontMeta.fontFamily }]}>
                {lockMode === 'none' ? 'Open Anytime' : `Deliver ${deliveryDisplay}`}
              </Text>
            </View>
          </View>

          <View style={[styles.stampOuter, { borderColor: paper.border }]}>
            <View style={[styles.stampInner, { borderColor: seal.fill }]}>
              <WaxSealSvg color={sealColor} emblem={sealEmblem} size={24} />
              <Text style={[styles.stampCaption, { color: seal.fill }]}>POST</Text>
            </View>
          </View>
        </View>

        {/* Subject / Title */}
        <TextInput
          style={[
            styles.subjectInput,
            {
              color: paper.ink,
              borderBottomColor: paper.ruleLine,
              fontFamily: fontMeta.fontFamily,
            },
          ]}
          value={title}
          onChangeText={onChangeTitle}
          placeholder="Letter subject (optional)..."
          placeholderTextColor={paper.mutedInk}
        />

        {/* Salutation */}
        <TextInput
          style={[
            styles.salutationInput,
            {
              color: paper.ink,
              fontFamily: fontMeta.fontFamily,
              fontSize: Math.max(15, fontMeta.bodySize),
            },
          ]}
          value={salutation}
          onChangeText={onChangeSalutation}
          placeholder="Dear Future Me,"
          placeholderTextColor={paper.mutedInk}
        />

        {/* Ruled / Cotton Writing Area */}
        <View style={styles.ruledWrap}>
          {ruledPaper && (
            <View pointerEvents="none" style={[styles.ruleLinesLayer, { paddingTop: fontMeta.lineHeight - 2, gap: fontMeta.lineHeight - 1 }]}>
              {RULE_LINES.map((_, idx) => (
                <View key={idx} style={[styles.ruleLine, { backgroundColor: paper.ruleLine }]} />
              ))}
            </View>
          )}
          <TextInput
            style={[
              styles.bodyInput,
              {
                color: paper.ink,
                fontFamily: fontMeta.fontFamily,
                fontSize: fontMeta.bodySize,
                lineHeight: fontMeta.lineHeight,
              },
            ]}
            value={body}
            onChangeText={onChangeBody}
            placeholder="Write what you hope you remember, celebrate, or let go of..."
            placeholderTextColor={paper.mutedInk}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Sign-off & Word Count */}
        <View style={styles.paperFooter}>
          <Text style={[styles.wordCount, { color: paper.mutedInk }]}>
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
          </Text>
          <TextInput
            style={[
              styles.signOffInput,
              { color: paper.mutedInk, fontFamily: fontMeta.fontFamily },
            ]}
            value={signOff}
            onChangeText={onChangeSignOff}
            placeholder="Yours, Present Me"
            placeholderTextColor={paper.mutedInk}
            textAlign="right"
          />
        </View>
      </View>

      {/* Typography, Paper Stock & Delivery Controls */}
      <View style={styles.controlsCard}>
        <View style={styles.labelRow}>
          <Text style={styles.controlLabel}>LETTER TYPOGRAPHY</Text>
          <TouchableOpacity
            onPress={() => {
              void Haptics.selectionAsync();
              onChangeRuledPaper(!ruledPaper);
            }}
            style={styles.ruledToggle}
          >
            <Ionicons
              name={ruledPaper ? 'reorder-four' : 'document-outline'}
              size={13}
              color={theme.primary}
            />
            <Text style={[styles.ruledToggleText, { color: theme.primary }]}>
              {ruledPaper ? 'Ruled' : 'Cotton'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.swatchesRow}>
          {(Object.keys(LETTER_FONTS) as LetterFont[]).map((key) => {
            const f = LETTER_FONTS[key];
            const active = fontStyle === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChangeFontStyle(key);
                }}
                style={[
                  styles.fontChip,
                  {
                    backgroundColor: active ? `${theme.primary}16` : theme.surface,
                    borderColor: active ? theme.primary : theme.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.fontChipTitle,
                    { color: active ? theme.primary : theme.textPrimary, fontFamily: f.fontFamily },
                  ]}
                >
                  {f.label}
                </Text>
                <Text style={[styles.fontChipHint, { color: theme.textMuted }]}>{f.hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.controlLabel}>PAPER STOCK &amp; WAX SEAL</Text>
        <View style={styles.swatchesRow}>
          {(Object.keys(PAPER_PALETTES) as PaperStyle[]).map((key) => {
            const p = PAPER_PALETTES[key];
            const active = paperStyle === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onChangePaperStyle(key);
                }}
                style={[
                  styles.paperChip,
                  { backgroundColor: p.bg, borderColor: active ? theme.primary : p.border },
                  active && styles.chipActiveBorder,
                ]}
              >
                <Text style={[styles.paperChipText, { color: p.ink }]}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.sealRow}>
          <View style={styles.sealColors}>
            {(Object.keys(SEAL_PALETTES) as SealColor[]).map((key) => {
              const s = SEAL_PALETTES[key];
              const active = sealColor === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onChangeSealColor(key);
                  }}
                  style={[
                    styles.waxDot,
                    { backgroundColor: s.fill, borderColor: active ? theme.textPrimary : s.rim },
                    active && styles.waxDotActive,
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.emblemsRow}>
            {SEAL_EMBLEMS.map((e) => {
              const active = sealEmblem === e.id;
              return (
                <TouchableOpacity
                  key={e.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onChangeSealEmblem(e.id);
                  }}
                  style={[
                    styles.emblemBtn,
                    active && { borderColor: seal.fill, backgroundColor: `${seal.fill}16` },
                  ]}
                >
                  <WaxSealSvg color={sealColor} emblem={e.id} size={22} />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <Text style={styles.controlLabel}>DELIVERY &amp; TIME LOCK</Text>
        <View style={styles.lockSegment}>
          <TouchableOpacity
            onPress={() => {
              void Haptics.selectionAsync();
              onChangeLockMode('scheduled');
            }}
            style={[
              styles.lockSegBtn,
              lockMode === 'scheduled' && { backgroundColor: `${theme.primary}1C`, borderColor: theme.primary },
            ]}
          >
            <Ionicons
              name="lock-closed-outline"
              size={14}
              color={lockMode === 'scheduled' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.lockSegText,
                { color: lockMode === 'scheduled' ? theme.primary : theme.textSecondary },
              ]}
            >
              Time-Locked
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              void Haptics.selectionAsync();
              onChangeLockMode('none');
            }}
            style={[
              styles.lockSegBtn,
              lockMode === 'none' && { backgroundColor: `${theme.primary}1C`, borderColor: theme.primary },
            ]}
          >
            <Ionicons
              name="lock-open-outline"
              size={14}
              color={lockMode === 'none' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.lockSegText,
                { color: lockMode === 'none' ? theme.primary : theme.textSecondary },
              ]}
            >
              No Lock · Open Anytime
            </Text>
          </TouchableOpacity>
        </View>

        {lockMode === 'scheduled' && (
          <>
            <View style={styles.presetRow}>
              {presets.map((p) => {
                const active = unlockDate === p.date;
                return (
                  <TouchableOpacity
                    key={p.label}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onChangeUnlock(p.date, buildUnlockIso(p.date, initHour, initMin));
                    }}
                    style={[styles.presetBtn, active && styles.presetBtnActive]}
                  >
                    <Text style={[styles.presetText, active && { color: theme.primary }]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={() => {
                  void Haptics.selectionAsync();
                  setPickerVisible(true);
                }}
                style={[styles.calendarBtn, { borderColor: theme.primary }]}
              >
                <Ionicons name="calendar-outline" size={14} color={theme.primary} />
                <Text style={[styles.presetText, { color: theme.primary }]}>Calendar &amp; Time</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.deliveryHint, { color: theme.textSecondary }]}>
              Unlocks on {deliveryDisplay}
            </Text>
          </>
        )}

        <TouchableOpacity
          activeOpacity={0.9}
          onPress={onSeal}
          disabled={!body.trim()}
          style={[
            styles.sealBtn,
            { backgroundColor: seal.fill },
            !body.trim() && { opacity: 0.45 },
          ]}
        >
          <Ionicons name="mail" size={16} color="#FFFFFF" />
          <Text style={styles.sealBtnText}>
            {lockMode === 'none' ? 'Fold & Save Keepsake' : 'Fold & Seal Envelope'}
          </Text>
        </TouchableOpacity>
      </View>

      <LetterUnlockPickerModal
        visible={pickerVisible}
        initialDate={unlockDate}
        initialHour24={initHour}
        initialMinute={initMin}
        onClose={() => setPickerVisible(false)}
        onConfirm={(d, _h, _m, iso) => onChangeUnlock(d, iso)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    outer: { gap: 12 },
    paperCard: {
      borderRadius: 16,
      borderWidth: 1,
      padding: 20,
      gap: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.14,
      shadowRadius: 14,
      elevation: 4,
    },
    paperHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    postmarkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    postmark: { gap: 2, flex: 1 },
    postmarkKicker: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1.3 },
    postmarkDate: { fontSize: 13.5, fontWeight: '600' },
    stampOuter: {
      width: 46,
      height: 54,
      borderRadius: 4,
      borderWidth: 1,
      borderStyle: 'dashed',
      padding: 3,
    },
    stampInner: {
      flex: 1,
      borderWidth: 1,
      borderRadius: 2,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    stampCaption: { fontSize: 7, fontWeight: '900', letterSpacing: 1 },
    subjectInput: {
      fontSize: 19,
      fontWeight: '700',
      paddingVertical: 6,
      borderBottomWidth: 1,
    },
    salutationInput: {
      fontWeight: '600',
      paddingVertical: 2,
    },
    ruledWrap: {
      position: 'relative',
      minHeight: 175,
    },
    ruleLinesLayer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    ruleLine: {
      height: 1,
      width: '100%',
    },
    bodyInput: {
      minHeight: 175,
      paddingTop: 0,
      paddingBottom: 8,
    },
    paperFooter: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: 6,
      gap: 12,
    },
    wordCount: { fontSize: 11, fontWeight: '600' },
    signOffInput: { fontSize: 14, fontStyle: 'italic', flex: 1 },
    controlsCard: {
      borderRadius: 18,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    controlLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: theme.textMuted,
    },
    ruledToggle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    ruledToggleText: { fontSize: 11, fontWeight: '700' },
    swatchesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    fontChip: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 12,
      borderWidth: 1,
      minWidth: 76,
    },
    fontChipTitle: { fontSize: 14, fontWeight: '700' },
    fontChipHint: { fontSize: 10, marginTop: 1 },
    paperChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
      borderWidth: 1.5,
    },
    chipActiveBorder: { borderWidth: 2 },
    paperChipText: { fontSize: 12.5, fontWeight: '700' },
    sealRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    sealColors: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    waxDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
    waxDotActive: { transform: [{ scale: 1.12 }] },
    emblemsRow: { flexDirection: 'row', gap: 6 },
    emblemBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lockSegment: { flexDirection: 'row', gap: 8 },
    lockSegBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
    },
    lockSegText: { fontSize: 12, fontWeight: '700' },
    presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    presetBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.surface,
    },
    presetBtnActive: {
      borderColor: theme.primary,
      backgroundColor: `${theme.primary}18`,
    },
    calendarBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      backgroundColor: theme.surface,
    },
    presetText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    deliveryHint: { fontSize: 11.5, fontWeight: '600' },
    sealBtn: {
      marginTop: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: 14,
    },
    sealBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  });
