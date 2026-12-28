import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { BookHighlight, CozyBook } from './types';
import { BookCoverPatternSvg } from './BookCoverPatternSvg';

interface BookOpenModalProps {
  book: CozyBook | null;
  onClose: () => void;
  onUpdate: (patch: Partial<CozyBook>) => void;
  onEdit: (book: CozyBook) => void;
  onDelete: (id: string) => void;
}

const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

function formatTimer(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BookOpenModal({
  book,
  onClose,
  onUpdate,
  onEdit,
  onDelete,
}: BookOpenModalProps) {
  const reduceMotion = useReducedMotion();
  const [mountNow] = useState(() => Date.now());
  const [spreadWidth, setSpreadWidth] = useState(300);
  const [activeTab, setActiveTab] = useState<'read' | 'highlights'>('read');
  const [manualPageInput, setManualPageInput] = useState('');

  // Live Reading Session Timer
  const [timerActive, setTimerActive] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Highlights & What I Learned composer
  const [noteKind, setNoteKind] = useState<'learned' | 'highlight'>('learned');
  const [notePageInput, setNotePageInput] = useState('');
  const [noteText, setNoteText] = useState('');

  const modalAnim = useSharedValue(0);
  const coverOpen = useSharedValue(0);
  const pageFlip = useSharedValue(0);

  useEffect(() => {
    if (!book) {
      modalAnim.set(0);
      coverOpen.set(0);
      pageFlip.set(0);
      return;
    }

    const tReset = setTimeout(() => {
      setActiveTab('read');
      setTimerActive(false);
      setTimerRunning(false);
      setTimerSeconds(0);
      setNotePageInput(String(book.currentPage));
    }, 0);

    if (reduceMotion) {
      modalAnim.set(withTiming(1, { duration: 180 }));
      coverOpen.set(1);
      return () => clearTimeout(tReset);
    }

    modalAnim.set(0);
    coverOpen.set(0);
    pageFlip.set(0);
    modalAnim.set(withTiming(1, { duration: 240, easing: EASE_OUT }));
    coverOpen.set(withTiming(1, { duration: 520, easing: EASE_OUT }));
    return () => clearTimeout(tReset);
  }, [book?.id, reduceMotion, modalAnim, coverOpen, pageFlip]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const modalStyle = useAnimatedStyle(() => ({
    opacity: modalAnim.value,
    transform: [
      { scale: interpolate(modalAnim.value, [0, 1], [0.92, 1]) },
      { translateY: interpolate(modalAnim.value, [0, 1], [16, 0]) },
    ],
  }));

  const hingedCoverStyle = useAnimatedStyle(() => {
    const halfW = spreadWidth / 2;
    const deg = interpolate(coverOpen.value, [0, 1], [0, -172]);
    return {
      opacity: interpolate(coverOpen.value, [0, 0.72, 1], [1, 0.9, 0]),
      transform: [
        { perspective: 1200 },
        { translateX: -halfW },
        { rotateY: `${deg}deg` },
        { translateX: halfW },
      ],
    };
  });

  const turningLeafStyle = useAnimatedStyle(() => {
    const quarterW = spreadWidth / 4;
    const deg = interpolate(pageFlip.value, [0, 1], [0, -180]);
    const isActive = pageFlip.value > 0.01 && pageFlip.value < 0.99;
    return {
      opacity: isActive ? 1 : 0,
      transform: [
        { perspective: 1100 },
        { translateX: -quarterW },
        { rotateY: `${deg}deg` },
        { translateX: quarterW },
      ],
    };
  });

  const foldShadowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pageFlip.value, [0, 0.5, 1], [0, 0.36, 0]),
  }));

  const sortedHighlights = useMemo(() => {
    const list = book?.highlights ?? [];
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return a.page - b.page;
    });
  }, [book?.highlights]);

  if (!book) return null;

  const pct = Math.min(100, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100));
  const remaining = Math.max(0, book.totalPages - book.currentPage);
  const daysLeft = Math.max(
    1,
    Math.ceil((new Date(book.finishBy || '2027-01-30').getTime() - mountNow) / 86_400_000)
  );
  const pace = remaining === 0 ? 0 : Math.max(1, Math.ceil(remaining / daysLeft));

  const triggerSetPage = (targetPage: number) => {
    const clamped = Math.max(0, Math.min(book.totalPages, targetPage));
    if (clamped === book.currentPage) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reduceMotion) {
      pageFlip.set(0);
      pageFlip.set(
        withTiming(1, { duration: 400, easing: EASE_OUT }, () => {
          pageFlip.set(0);
        })
      );
    }
    setNotePageInput(String(clamped));
    onUpdate({
      currentPage: clamped,
      status: clamped >= book.totalPages ? 'finished' : 'reading',
    });
  };

  const triggerPageTurn = (delta: number) => {
    triggerSetPage(book.currentPage + delta);
  };

  const handleManualPageSubmit = () => {
    const parsed = parseInt(manualPageInput, 10);
    if (!Number.isNaN(parsed)) {
      triggerSetPage(parsed);
    }
    setManualPageInput('');
  };

  const handleStartOrPauseTimer = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!timerActive) {
      setTimerActive(true);
      setTimerSeconds(0);
      setTimerRunning(true);
    } else {
      setTimerRunning((r) => !r);
    }
  };

  const handleStopAndSaveTimer = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTimerRunning(false);
    setTimerActive(false);
    if (timerSeconds >= 10) {
      const mins = Math.max(1, Math.round(timerSeconds / 60));
      onUpdate({ totalMinutesRead: (book.totalMinutesRead ?? 0) + mins });
    }
    setTimerSeconds(0);
  };

  const handleAddHighlight = () => {
    if (!noteText.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const pageNum = Math.max(
      0,
      Math.min(book.totalPages, parseInt(notePageInput, 10) || book.currentPage)
    );
    const item: BookHighlight = {
      id: `hl-${Date.now()}`,
      page: pageNum,
      kind: noteKind,
      text: noteText.trim(),
      pinned: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const nextList = [item, ...(book.highlights ?? [])];
    onUpdate({
      highlights: nextList,
      notes: noteKind === 'learned' && !book.notes ? item.text : book.notes,
    });
    setNoteText('');
  };

  const handleTogglePin = (id: string) => {
    void Haptics.selectionAsync();
    const nextList = (book.highlights ?? []).map((h) =>
      h.id === id ? { ...h, pinned: !h.pinned } : h
    );
    onUpdate({ highlights: nextList });
  };

  const handleDeleteHighlight = (id: string) => {
    const nextList = (book.highlights ?? []).filter((h) => h.id !== id);
    onUpdate({ highlights: nextList });
  };

  const handleClose = () => {
    void Haptics.selectionAsync();
    if (timerActive && timerSeconds >= 10) {
      const mins = Math.max(1, Math.round(timerSeconds / 60));
      onUpdate({ totalMinutesRead: (book.totalMinutesRead ?? 0) + mins });
    }
    setTimerRunning(false);
    setTimerActive(false);
    if (reduceMotion) {
      onClose();
      return;
    }
    coverOpen.set(withTiming(0, { duration: 320, easing: EASE_OUT }));
    modalAnim.set(
      withTiming(0, { duration: 320, easing: EASE_OUT }, (finished) => {
        if (finished) {
          runOnJS(onClose)();
        }
      })
    );
  };

  return (
    <Modal visible={Boolean(book)} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={styles.backdrop} onPress={handleClose}>
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.pressWrap}>
            <Animated.View style={[styles.sheet, modalStyle]}>
              <View style={styles.header}>
                <Text style={styles.title} numberOfLines={1}>
                  {book.title}
                </Text>
                <TouchableOpacity onPress={handleClose} hitSlop={8}>
                  <Ionicons name="close" size={22} color="#5D3D47" />
                </TouchableOpacity>
              </View>

              {/* Mode Tabs: Read & Log vs Highlights & Learned */}
              <View style={styles.tabBar}>
                <TouchableOpacity
                  onPress={() => setActiveTab('read')}
                  style={[styles.tabPill, activeTab === 'read' && styles.tabPillActive]}
                >
                  <Ionicons
                    name="book-outline"
                    size={13}
                    color={activeTab === 'read' ? '#FFFFFF' : '#5D3D47'}
                  />
                  <Text style={[styles.tabText, activeTab === 'read' && styles.tabTextActive]}>
                    Read &amp; Log
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setActiveTab('highlights')}
                  style={[styles.tabPill, activeTab === 'highlights' && styles.tabPillActive]}
                >
                  <Ionicons
                    name="bookmark-outline"
                    size={13}
                    color={activeTab === 'highlights' ? '#FFFFFF' : '#5D3D47'}
                  />
                  <Text style={[styles.tabText, activeTab === 'highlights' && styles.tabTextActive]}>
                    Highlights &amp; Learned ({(book.highlights ?? []).length})
                  </Text>
                </TouchableOpacity>
              </View>

              {activeTab === 'read' ? (
                <>
                  {/* Burgundy Leather Binding + 2 Cream Pages + 3D Cover Hinge */}
                  <View style={styles.binding}>
                    <View
                      style={styles.spread}
                      onLayout={(e) => {
                        const w = e.nativeEvent.layout.width;
                        if (w > 0) setSpreadWidth(w);
                      }}
                    >
                      <View
                        pointerEvents="none"
                        style={[
                          styles.ribbonBookmark,
                          { right: `${Math.max(8, 50 - pct * 0.4)}%` },
                        ]}
                      />
                      <View pointerEvents="none" style={styles.centerGutter} />

                      {/* Left Page: Cover + Author + Stars */}
                      <View style={styles.leftPage}>
                        <View style={[styles.miniCover, { backgroundColor: book.coverColor }]}>
                          <BookCoverPatternSvg
                            pattern={book.coverPattern}
                            imageUrl={book.coverImageUrl}
                          />
                          <View style={styles.spineCrease} />
                          <Text style={styles.miniCoverTitle} numberOfLines={3}>
                            {book.title}
                          </Text>
                        </View>
                        <Text style={styles.authorText} numberOfLines={1}>
                          {book.author}
                        </Text>
                        <View style={styles.starsRow}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <TouchableOpacity
                              key={s}
                              onPress={() => {
                                void Haptics.selectionAsync();
                                onUpdate({ rating: s });
                              }}
                            >
                              <Ionicons
                                name={s <= book.rating ? 'star' : 'star-outline'}
                                size={15}
                                color={s <= book.rating ? '#F59E0B' : '#C7B8A5'}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>

                      {/* Right Page: % Progress + Pace + Live Timer */}
                      <View style={styles.rightPage}>
                        <View style={[styles.pctRing, { borderColor: book.coverColor }]}>
                          <Text style={styles.pctText}>{pct}%</Text>
                        </View>
                        <Text style={styles.pageCount}>
                          Page {book.currentPage} of {book.totalPages}
                        </Text>
                        <Text style={styles.paceText}>
                          {book.status === 'finished'
                            ? 'Finished!'
                            : `${pace} pages/day · ${book.totalMinutesRead ?? 0}m read`}
                        </Text>

                        {/* Live Reading Timer with Pause / Resume / Stop */}
                        {!timerActive ? (
                          <TouchableOpacity onPress={handleStartOrPauseTimer} style={styles.timerBtn}>
                            <Ionicons name="play-circle" size={15} color="#7A183B" />
                            <Text style={styles.timerBtnText}>Start Reading</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.timerControls}>
                            <TouchableOpacity
                              onPress={handleStartOrPauseTimer}
                              style={[styles.timerBtn, timerRunning && styles.timerBtnActive]}
                            >
                              <Ionicons
                                name={timerRunning ? 'pause-circle' : 'play-circle'}
                                size={14}
                                color={timerRunning ? '#FFFFFF' : '#7A183B'}
                              />
                              <Text
                                style={[
                                  styles.timerBtnText,
                                  timerRunning && { color: '#FFFFFF' },
                                ]}
                              >
                                {timerRunning ? 'Pause' : 'Resume'} ({formatTimer(timerSeconds)})
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={handleStopAndSaveTimer}
                              style={styles.timerStopBtn}
                              accessibilityLabel="Save & stop reading timer"
                            >
                              <Ionicons name="stop" size={12} color="#7A183B" />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>

                      <Animated.View pointerEvents="none" style={[styles.turningLeaf, turningLeafStyle]}>
                        <Animated.View style={[styles.foldShadow, foldShadowStyle]} />
                      </Animated.View>

                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.hingedCover,
                          { backgroundColor: book.coverColor },
                          hingedCoverStyle,
                        ]}
                      >
                        <BookCoverPatternSvg
                          pattern={book.coverPattern}
                          imageUrl={book.coverImageUrl}
                        />
                        <View style={styles.coverSpineBand} />
                        <View style={styles.coverGoldFrame}>
                          <Text style={styles.coverHeroTitle} numberOfLines={3}>
                            {book.title}
                          </Text>
                          <Text style={styles.coverHeroAuthor} numberOfLines={1}>
                            {book.author}
                          </Text>
                        </View>
                      </Animated.View>
                    </View>
                  </View>

                  {/* Manual Page Jump + Quick Page Turn Controls */}
                  <View style={styles.manualRow}>
                    <TouchableOpacity
                      onPress={() => triggerPageTurn(-1)}
                      style={styles.stepBtn}
                      accessibilityLabel="Previous page"
                    >
                      <Text style={styles.stepBtnText}>-1</Text>
                    </TouchableOpacity>
                    <View style={styles.manualInputWrap}>
                      <Text style={styles.manualPrefix}>Page</Text>
                      <TextInput
                        style={styles.manualInput}
                        value={manualPageInput}
                        onChangeText={setManualPageInput}
                        onSubmitEditing={handleManualPageSubmit}
                        placeholder={String(book.currentPage)}
                        placeholderTextColor="#7A5E56"
                        keyboardType="number-pad"
                        returnKeyType="done"
                      />
                      <Text style={styles.manualSuffix}>/ {book.totalPages}</Text>
                    </View>
                    {manualPageInput.trim().length > 0 ? (
                      <TouchableOpacity onPress={handleManualPageSubmit} style={styles.goBtn}>
                        <Text style={styles.goBtnText}>Go</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => triggerPageTurn(1)}
                        style={styles.stepBtn}
                        accessibilityLabel="Next page"
                      >
                        <Text style={styles.stepBtnText}>+1</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.controlsRow}>
                    {[5, 10, 25].map((inc) => (
                      <TouchableOpacity
                        key={inc}
                        onPress={() => triggerPageTurn(inc)}
                        style={styles.pagePill}
                      >
                        <Text style={styles.pagePillText}>+{inc} pages</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : (
                /* Highlights & What I Learned Tab (Stable typing, zero spread jump) */
                <View style={styles.highlightsWrap}>
                  <View style={styles.composerCard}>
                    <View style={styles.composerTop}>
                      <View style={styles.kindRow}>
                        {(['learned', 'highlight'] as const).map((k) => (
                          <TouchableOpacity
                            key={k}
                            onPress={() => setNoteKind(k)}
                            style={[styles.kindChip, noteKind === k && styles.kindChipActive]}
                          >
                            <Text
                              style={[
                                styles.kindChipText,
                                noteKind === k && { color: '#FFFFFF' },
                              ]}
                            >
                              {k === 'learned' ? 'What I Learned' : 'Highlight'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <View style={styles.pinPageBox}>
                        <Text style={styles.pinPageLabel}>p.</Text>
                        <TextInput
                          style={styles.pinPageInput}
                          value={notePageInput}
                          onChangeText={setNotePageInput}
                          keyboardType="number-pad"
                          placeholder={String(book.currentPage)}
                          placeholderTextColor="#9D877E"
                        />
                      </View>
                    </View>

                    <TextInput
                      style={styles.highlightInput}
                      value={noteText}
                      onChangeText={setNoteText}
                      placeholder={
                        noteKind === 'learned'
                          ? 'Key takeaway from this page...'
                          : 'Favorite quote or passage...'
                      }
                      placeholderTextColor="#9D877E"
                      multiline
                      scrollEnabled
                    />

                    <TouchableOpacity
                      onPress={handleAddHighlight}
                      disabled={!noteText.trim()}
                      style={[styles.pinBtn, !noteText.trim() && { opacity: 0.45 }]}
                    >
                      <Ionicons name="pin" size={14} color="#FFFFFF" />
                      <Text style={styles.pinBtnText}>
                        Pin to Page {notePageInput || book.currentPage}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView
                    style={styles.highlightsList}
                    contentContainerStyle={{ gap: 8 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {sortedHighlights.length === 0 ? (
                      <Text style={styles.emptyNotes}>
                        No pinned highlights yet. Capture a quote or lesson above!
                      </Text>
                    ) : (
                      sortedHighlights.map((h) => (
                        <View key={h.id} style={styles.hlCard}>
                          <View style={styles.hlTop}>
                            <TouchableOpacity
                              onPress={() => {
                                setActiveTab('read');
                                triggerSetPage(h.page);
                              }}
                              style={styles.hlPageBadge}
                            >
                              <Text style={styles.hlPageText}>p. {h.page}</Text>
                            </TouchableOpacity>
                            <Text style={styles.hlKindLabel}>
                              {h.kind === 'learned' ? 'LEARNED' : 'HIGHLIGHT'}
                            </Text>
                            <View style={{ flex: 1 }} />
                            <TouchableOpacity onPress={() => handleTogglePin(h.id)} hitSlop={6}>
                              <Ionicons
                                name={h.pinned ? 'star' : 'star-outline'}
                                size={15}
                                color={h.pinned ? '#D97706' : '#A89684'}
                              />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleDeleteHighlight(h.id)}
                              hitSlop={6}
                              style={{ marginLeft: 8 }}
                            >
                              <Ionicons name="trash-outline" size={14} color="#9D877E" />
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.hlText}>{h.text}</Text>
                        </View>
                      ))
                    )}
                  </ScrollView>
                </View>
              )}

              {/* Footer */}
              <View style={styles.footer}>
                <View style={styles.footerLeft}>
                  <TouchableOpacity
                    onPress={() => {
                      onClose();
                      onEdit(book);
                    }}
                    style={styles.linkBtn}
                  >
                    <Ionicons name="pencil-outline" size={14} color="#6D4B55" />
                    <Text style={styles.linkBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      onDelete(book.id);
                      onClose();
                    }}
                    style={styles.linkBtn}
                  >
                    <Ionicons name="trash-outline" size={14} color="#DC2626" />
                    <Text style={[styles.linkBtnText, { color: '#DC2626' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.footerRight}>
                  {book.status !== 'finished' ? (
                    <TouchableOpacity
                      onPress={() => {
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        onUpdate({ currentPage: book.totalPages, status: 'finished' });
                        handleClose();
                      }}
                      style={styles.finishOutlineBtn}
                    >
                      <Ionicons name="checkmark-done" size={14} color="#7A183B" />
                      <Text style={styles.finishOutlineText}>Finished</Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity onPress={handleClose} style={styles.finishBtn}>
                    <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                    <Text style={styles.finishBtnText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Animated.View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 8, 14, 0.7)',
    justifyContent: 'center',
    padding: 16,
  },
  pressWrap: { width: '100%' },
  sheet: {
    borderRadius: 24,
    backgroundColor: '#FAF4EA',
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    fontWeight: '700',
    color: '#331821',
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
  },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  tabPillActive: {
    backgroundColor: '#4A1C2B',
  },
  tabText: { fontSize: 11.5, fontWeight: '800', color: '#5D3D47' },
  tabTextActive: { color: '#FFFFFF' },
  binding: {
    borderRadius: 16,
    backgroundColor: '#4A1C2B',
    padding: 8,
  },
  spread: {
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: '#FCF8F0',
    overflow: 'hidden',
    position: 'relative',
    minHeight: 214,
  },
  ribbonBookmark: {
    position: 'absolute',
    top: 0,
    width: 10,
    height: 26,
    backgroundColor: '#9F1239',
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    zIndex: 6,
  },
  centerGutter: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 6,
    marginLeft: -3,
    backgroundColor: 'rgba(92, 61, 46, 0.12)',
    zIndex: 5,
  },
  turningLeaf: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: '50%',
    backgroundColor: '#FBF5E8',
    borderLeftWidth: 1,
    borderLeftColor: '#DFD2C0',
    zIndex: 12,
  },
  foldShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#3E2723',
  },
  hingedCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 10,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    zIndex: 20,
  },
  coverSpineBand: {
    position: 'absolute',
    left: 10,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  coverGoldFrame: {
    width: '86%',
    height: '86%',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(253, 230, 138, 0.55)',
    padding: 14,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  coverHeroTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    fontWeight: '700',
    color: '#FAF4EA',
    textAlign: 'center',
  },
  coverHeroAuthor: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(250, 244, 234, 0.82)',
  },
  leftPage: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#E6DAC8',
    gap: 6,
  },
  miniCover: {
    width: 78,
    height: 112,
    borderRadius: 8,
    padding: 8,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  spineCrease: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  miniCoverTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  authorText: { fontSize: 11, fontWeight: '600', color: '#7A5E56' },
  starsRow: { flexDirection: 'row', gap: 3 },
  rightPage: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pctRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctText: { fontSize: 13, fontWeight: '900', color: '#331821' },
  pageCount: { fontSize: 12, fontWeight: '800', color: '#331821', textAlign: 'center' },
  paceText: { fontSize: 10, color: '#7A5E56', textAlign: 'center' },
  timerBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  timerBtnActive: {
    backgroundColor: '#7A183B',
  },
  timerBtnText: { fontSize: 10.5, fontWeight: '800', color: '#7A183B' },
  timerControls: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timerStopBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#EFE5D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 34,
    height: 32,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 12, fontWeight: '800', color: '#331821' },
  manualInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 999,
    backgroundColor: '#F3EAD9',
    borderWidth: 1,
    borderColor: '#DFD2C0',
  },
  manualPrefix: { fontSize: 11, fontWeight: '700', color: '#7A5E56' },
  manualInput: {
    minWidth: 34,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '900',
    color: '#331821',
    paddingVertical: 0,
  },
  manualSuffix: { fontSize: 11, fontWeight: '700', color: '#7A5E56' },
  goBtn: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    backgroundColor: '#7A183B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goBtnText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  pagePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  pagePillText: { fontSize: 11.5, fontWeight: '800', color: '#331821' },
  highlightsWrap: { gap: 10 },
  composerCard: {
    borderRadius: 14,
    backgroundColor: '#F4ECE0',
    borderWidth: 1,
    borderColor: '#E6DAC8',
    padding: 10,
    gap: 8,
  },
  composerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kindRow: { flexDirection: 'row', gap: 6 },
  kindChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#E8DDD0',
  },
  kindChipActive: { backgroundColor: '#7A183B' },
  kindChipText: { fontSize: 10.5, fontWeight: '800', color: '#5D3D47' },
  pinPageBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DFD2C0',
  },
  pinPageLabel: { fontSize: 11, fontWeight: '800', color: '#7A5E56' },
  pinPageInput: {
    minWidth: 28,
    fontSize: 12,
    fontWeight: '800',
    color: '#331821',
    paddingVertical: 0,
    textAlign: 'center',
  },
  highlightInput: {
    height: 68,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6DAC8',
    padding: 10,
    fontFamily: SERIF_FONT,
    fontSize: 13,
    color: '#331821',
    textAlignVertical: 'top',
  },
  pinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#7A183B',
  },
  pinBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  highlightsList: { maxHeight: 165 },
  emptyNotes: { fontSize: 12, color: '#7A5E56', textAlign: 'center', paddingVertical: 14 },
  hlCard: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6DAC8',
    padding: 10,
    gap: 4,
  },
  hlTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hlPageBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#EFE5D8',
  },
  hlPageText: { fontSize: 10.5, fontWeight: '800', color: '#7A183B' },
  hlKindLabel: { fontSize: 9.5, fontWeight: '800', color: '#8C6E63', letterSpacing: 0.6 },
  hlText: {
    fontFamily: SERIF_FONT,
    fontSize: 13,
    lineHeight: 18,
    color: '#331821',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E6DAC8',
  },
  footerLeft: { flexDirection: 'row', gap: 14 },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  finishOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C7A8B2',
    backgroundColor: '#FAF4EA',
  },
  finishOutlineText: { fontSize: 11.5, fontWeight: '800', color: '#7A183B' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkBtnText: { fontSize: 12, fontWeight: '700', color: '#6D4B55' },
  finishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#7A183B',
  },
  finishBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
});
