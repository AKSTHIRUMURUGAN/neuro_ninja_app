import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { NoteItem } from '../../services/notes/notes-service';
import {
  copyNoteToClipboard,
  exportNoteAsImage,
  exportNoteAsPdf,
  exportNoteAsTextFile,
  type NoteExportFormat,
  type NoteExportTheme,
} from '../../services/notes/note-export-service';
import { useNinjaTheme } from '../../context/theme-context';

interface NoteExportSheetProps {
  visible: boolean;
  note: Partial<NoteItem>;
  tags: string[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const FORMAT_OPTIONS: {
  id: NoteExportFormat;
  label: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}[] = [
  {
    id: 'pdf',
    label: 'PDF Document (.pdf)',
    subtitle: 'Best for printing, archiving & email',
    icon: 'document-text-outline',
    tint: '#EF4444',
  },
  {
    id: 'png',
    label: 'PNG Image (.png)',
    subtitle: 'Lossless sharp card export',
    icon: 'image-outline',
    tint: '#0EA5E9',
  },
  {
    id: 'jpg',
    label: 'JPG Image (.jpg)',
    subtitle: 'Smaller file for WhatsApp & social',
    icon: 'images-outline',
    tint: '#F59E0B',
  },
  {
    id: 'md',
    label: 'Markdown (.md)',
    subtitle: 'Preserves headings, lists & code',
    icon: 'code-slash-outline',
    tint: '#8B5CF6',
  },
  {
    id: 'txt',
    label: 'Plain Text (.txt)',
    subtitle: 'Universal text file for any app',
    icon: 'reader-outline',
    tint: '#10B981',
  },
];

export function NoteExportSheet({
  visible,
  note,
  tags,
  onClose,
  onSuccess,
  onError,
}: NoteExportSheetProps) {
  const { theme } = useNinjaTheme();
  const [exportTheme, setExportTheme] = useState<NoteExportTheme>(theme.isDark ? 'dark' : 'light');
  const [busyFormat, setBusyFormat] = useState<NoteExportFormat | null>(null);
  const captureRef = useRef<any>(null);

  if (!visible) return null;

  const isDarkCard = exportTheme === 'dark';
  const cardBg = isDarkCard ? '#1E293B' : '#FFFFFF';
  const cardCanvas = isDarkCard ? '#0F172A' : '#FFFBF6';
  const cardText = isDarkCard ? '#F1F5F9' : '#1E293B';
  const cardMuted = isDarkCard ? '#94A3B8' : '#64748B';
  const cardBorder = isDarkCard ? '#334155' : '#E7E0D6';
  const cardAccent = isDarkCard ? '#34D399' : '#0D9488';

  const displayTitle = note.title?.trim() || 'Untitled Note';
  const displayCategory = note.category || 'General';
  const displayDate = (note.updatedAt ? new Date(note.updatedAt) : new Date()).toLocaleDateString(
    undefined,
    {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }
  );
  const bodyText = (note.content || '').trim();
  const isLongNote = bodyText.length > 1800;
  const previewBody = isLongNote ? `${bodyText.slice(0, 1800)}…` : bodyText || 'Empty note';

  const handleExport = async (format: NoteExportFormat) => {
    if (busyFormat) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBusyFormat(format);
    try {
      if (format === 'pdf') {
        await exportNoteAsPdf(note, tags, exportTheme);
      } else if (format === 'png' || format === 'jpg') {
        await exportNoteAsImage(captureRef, note, format);
      } else {
        await exportNoteAsTextFile(note, tags, format);
      }
      onSuccess(`Exported as .${format.toUpperCase()}`);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyFormat(null);
    }
  };

  const handleCopy = async () => {
    void Haptics.selectionAsync();
    await copyNoteToClipboard(note, tags, 'txt');
    onSuccess('Note copied to clipboard');
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.cardBorder },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.cardBorder }]} />

          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Export Note</Text>
              <Text style={[styles.subtitle, { color: theme.textMuted }]}>
                Choose a format to save or share
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {/* Light / Dark Style Toggle for Visual Formats */}
            <View style={styles.themeRow}>
              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                CARD &amp; PDF STYLE
              </Text>
              <View style={styles.themePills}>
                {(
                  [
                    { id: 'light', label: 'Cozy Light', icon: 'sunny-outline' },
                    { id: 'dark', label: 'Midnight Dark', icon: 'moon-outline' },
                  ] as const
                ).map((opt) => {
                  const active = exportTheme === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setExportTheme(opt.id);
                      }}
                      style={[
                        styles.themePill,
                        {
                          backgroundColor: active ? theme.primarySoft : theme.bg,
                          borderColor: active ? theme.primary : theme.cardBorder,
                        },
                      ]}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={13}
                        color={active ? theme.primary : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.themePillText,
                          { color: active ? theme.primary : theme.textSecondary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Captureable Preview Card (used for PNG/JPG export) */}
            <View style={styles.previewWrap}>
              <View
                ref={captureRef}
                collapsable={false}
                style={[styles.captureFrame, { backgroundColor: cardCanvas }]}
              >
                <View
                  style={[
                    styles.captureCard,
                    { backgroundColor: cardBg, borderColor: cardBorder },
                  ]}
                >
                  <View style={styles.cardMetaRow}>
                    <View
                      style={[
                        styles.cardBadge,
                        {
                          backgroundColor: isDarkCard
                            ? 'rgba(52,211,153,0.16)'
                            : 'rgba(13,148,136,0.12)',
                        },
                      ]}
                    >
                      <Text style={[styles.cardBadgeText, { color: cardAccent }]}>
                        {displayCategory}
                      </Text>
                    </View>
                    <Text style={[styles.cardDate, { color: cardMuted }]}>{displayDate}</Text>
                  </View>

                  <Text style={[styles.cardTitle, { color: cardText }]}>{displayTitle}</Text>

                  {tags.length > 0 && (
                    <View style={styles.cardTagsRow}>
                      {tags.map((t) => (
                        <View
                          key={t}
                          style={[
                            styles.cardTag,
                            { backgroundColor: isDarkCard ? '#0B1120' : '#F3EFE9' },
                          ]}
                        >
                          <Text style={[styles.cardTagText, { color: cardMuted }]}>#{t}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={[styles.cardDivider, { backgroundColor: cardBorder }]} />

                  <Text style={[styles.cardBody, { color: cardText }]}>{previewBody}</Text>

                  <View style={[styles.cardFooter, { borderTopColor: cardBorder }]}>
                    <Text style={[styles.cardFooterText, { color: cardMuted }]}>
                      NeuroNinja Notes
                    </Text>
                    <Text style={[styles.cardFooterText, { color: cardMuted }]}>
                      {displayDate}
                    </Text>
                  </View>
                </View>
              </View>
              {isLongNote && (
                <Text style={[styles.longNoteHint, { color: theme.textMuted }]}>
                  Long note preview trimmed for image. Use PDF to export the complete document.
                </Text>
              )}
            </View>

            {/* Export Format Options */}
            <View style={{ gap: 8 }}>
              {FORMAT_OPTIONS.map((opt) => {
                const isBusy = busyFormat === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    disabled={Boolean(busyFormat)}
                    activeOpacity={0.82}
                    onPress={() => void handleExport(opt.id)}
                    style={[
                      styles.formatRow,
                      {
                        backgroundColor: theme.bg,
                        borderColor: theme.cardBorder,
                        opacity: busyFormat && !isBusy ? 0.55 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.formatIcon, { backgroundColor: `${opt.tint}1A` }]}>
                      <Ionicons name={opt.icon} size={19} color={opt.tint} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formatLabel, { color: theme.textPrimary }]}>
                        {opt.label}
                      </Text>
                      <Text style={[styles.formatSub, { color: theme.textMuted }]}>
                        {opt.subtitle}
                      </Text>
                    </View>
                    {isBusy ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <Ionicons name="share-outline" size={18} color={theme.textMuted} />
                    )}
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                disabled={Boolean(busyFormat)}
                activeOpacity={0.82}
                onPress={() => void handleCopy()}
                style={[
                  styles.copyBtn,
                  { borderColor: theme.cardBorder, backgroundColor: theme.bg },
                ]}
              >
                <Ionicons name="copy-outline" size={16} color={theme.textPrimary} />
                <Text style={[styles.copyBtnText, { color: theme.textPrimary }]}>
                  Copy Plain Text
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '88%',
    gap: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 1 },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  themePills: { flexDirection: 'row', gap: 6 },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  themePillText: { fontSize: 11, fontWeight: '700' },
  previewWrap: { gap: 6 },
  captureFrame: {
    borderRadius: 16,
    padding: 14,
  },
  captureCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  cardBadgeText: { fontSize: 10, fontWeight: '800' },
  cardDate: { fontSize: 10, fontWeight: '600' },
  cardTitle: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
  cardTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cardTag: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  cardTagText: { fontSize: 10, fontWeight: '600' },
  cardDivider: { height: 1, marginVertical: 2 },
  cardBody: { fontSize: 12.5, lineHeight: 18 },
  cardFooter: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cardFooterText: { fontSize: 9.5, fontWeight: '700' },
  longNoteHint: { fontSize: 11, fontStyle: 'italic' },
  formatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  formatIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatLabel: { fontSize: 13.5, fontWeight: '800' },
  formatSub: { fontSize: 11, marginTop: 1 },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 2,
  },
  copyBtnText: { fontSize: 13, fontWeight: '700' },
});
