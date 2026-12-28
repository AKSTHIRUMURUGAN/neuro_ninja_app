import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import { BookCoverPatternSvg } from './BookCoverPatternSvg';
import { BookOpenModal } from './BookOpenModal';
import { BookSpineAndCover } from './BookSpineAndCover';
import { LibraryAnalyticsSections } from './LibraryAnalyticsSections';
import { loadBooks, saveBooks } from './bookService';
import {
  COVER_COLORS,
  COVER_PATTERNS,
  type BookStatus,
  type CoverPattern,
  type CozyBook,
} from './types';

export function CozyBookshelf() {
  const [books, setBooks] = useState<CozyBook[]>([]);
  const [pulledId, setPulledId] = useState<string | null>(null);
  const [openBookId, setOpenBookId] = useState<string | null>(null);

  // Add / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftPages, setDraftPages] = useState('250');
  const [draftCurrent, setDraftCurrent] = useState('0');
  const [draftColor, setDraftColor] = useState<string>(COVER_COLORS[0]);
  const [draftPattern, setDraftPattern] = useState<CoverPattern>('waves');
  const [draftImageUrl, setDraftImageUrl] = useState<string>('');
  const [draftStatus, setDraftStatus] = useState<BookStatus>('reading');

  useEffect(() => {
    void loadBooks().then(setBooks);
  }, []);

  const persist = (next: CozyBook[]) => {
    setBooks(next);
    void saveBooks(next);
  };

  const readingBooks = useMemo(() => books.filter((b) => b.status === 'reading'), [books]);
  const shelfSpines = useMemo(() => books.filter((b) => b.status !== 'reading'), [books]);
  const finishedCount = useMemo(() => books.filter((b) => b.status === 'finished').length, [books]);
  const openBook = useMemo(() => books.find((b) => b.id === openBookId) ?? null, [books, openBookId]);
  const pulledIndex = useMemo(() => {
    if (!pulledId) return null;
    const idx = shelfSpines.findIndex((b) => b.id === pulledId);
    return idx >= 0 ? idx : null;
  }, [pulledId, shelfSpines]);

  const openAdd = () => {
    void Haptics.selectionAsync();
    setEditingId(null);
    setDraftTitle('');
    setDraftAuthor('');
    setDraftPages('250');
    setDraftCurrent('0');
    setDraftColor(COVER_COLORS[books.length % COVER_COLORS.length]);
    setDraftPattern(COVER_PATTERNS[books.length % COVER_PATTERNS.length].id);
    setDraftImageUrl('');
    setDraftStatus('reading');
    setFormOpen(true);
  };

  const openEdit = (b: CozyBook) => {
    setEditingId(b.id);
    setDraftTitle(b.title);
    setDraftAuthor(b.author);
    setDraftPages(String(b.totalPages));
    setDraftCurrent(String(b.currentPage));
    setDraftColor(b.coverColor);
    setDraftPattern(b.coverPattern ?? 'waves');
    setDraftImageUrl(b.coverImageUrl ?? '');
    setDraftStatus(b.status);
    setFormOpen(true);
  };

  const handlePickCoverPhoto = async () => {
    try {
      const { requireOptionalNativeModule } = await import('expo-modules-core');
      if (!requireOptionalNativeModule('ExponentImagePicker')) {
        Alert.alert(
          'Rebuild Required for Gallery Picker',
          'expo-image-picker was just added as a native module. Rebuild the debug APK (npx expo run:android) to pick from gallery, or paste a cover image URL above.'
        );
        return;
      }
      const ImagePicker = await import('expo-image-picker');
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [2, 3],
        quality: 0.8,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setDraftImageUrl(res.assets[0].uri);
      }
    } catch {
      Alert.alert(
        'Native Photo Picker Unavailable',
        'Rebuild the debug APK to use gallery picker, or paste a cover image URL above.'
      );
    }
  };

  const handleSaveBook = () => {
    if (!draftTitle.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const total = Math.max(10, parseInt(draftPages, 10) || 250);
    const current = Math.max(0, Math.min(total, parseInt(draftCurrent, 10) || 0));
    const status: BookStatus = current >= total ? 'finished' : draftStatus;

    if (editingId) {
      persist(
        books.map((b) =>
          b.id === editingId
            ? {
                ...b,
                title: draftTitle.trim(),
                author: draftAuthor.trim() || 'Unknown',
                totalPages: total,
                currentPage: current,
                coverColor: draftColor,
                coverPattern: draftPattern,
                coverImageUrl: draftImageUrl.trim() || undefined,
                status,
              }
            : b
        )
      );
    } else {
      const nextBook: CozyBook = {
        id: `mbk-${Date.now()}`,
        title: draftTitle.trim(),
        author: draftAuthor.trim() || 'Unknown',
        coverColor: draftColor,
        coverPattern: draftPattern,
        coverImageUrl: draftImageUrl.trim() || undefined,
        totalPages: total,
        currentPage: current,
        status,
        rating: 0,
        finishBy: '2027-02-01',
        notes: '',
        spineHeight: 106 + ((books.length * 7) % 16),
        spineWidth: 25 + ((books.length * 3) % 7),
      };
      persist([nextBook, ...books]);
    }
    setFormOpen(false);
  };

  return (
    <View>
      <View style={styles.shelfContainer}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.headerTitle}>Library</Text>
          <Text style={styles.headerSub}>{finishedCount} finished this year</Text>
        </View>
        <TouchableOpacity onPress={openAdd} style={styles.addBtn} accessibilityLabel="Add book">
          <Ionicons name="add" size={20} color="#FAF4EA" />
        </TouchableOpacity>
      </View>

      {/* Top Shelf: Featured Currently Reading */}
      <View style={styles.topShelf}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topShelfRow}>
          {readingBooks.length === 0 ? (
            <Text style={styles.emptyShelfText}>Tap + to add a book you are reading.</Text>
          ) : (
            readingBooks.map((book) => (
              <TouchableOpacity
                key={book.id}
                activeOpacity={0.9}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setPulledId(null);
                  setOpenBookId(book.id);
                }}
                style={styles.featuredBookRow}
              >
                <View style={[styles.featuredCover, { backgroundColor: book.coverColor, overflow: 'hidden' }]}>
                  <BookCoverPatternSvg pattern={book.coverPattern} imageUrl={book.coverImageUrl} />
                  <View style={styles.ribbon} />
                  <Text style={styles.featuredCoverTitle} numberOfLines={3}>
                    {book.title}
                  </Text>
                </View>
                <View style={styles.featuredMeta}>
                  <Text style={styles.featuredTitle} numberOfLines={2}>
                    {book.title}
                  </Text>
                  <Text style={styles.featuredPages}>
                    Page {book.currentPage} of {book.totalPages}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>

      {/* Bottom Shelf: Standing Spines + Lantern + Yearly Goal + Padippu */}
      <View style={styles.bottomShelf}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bottomShelfRow}>
          {shelfSpines.map((book, idx) => (
            <BookSpineAndCover
              key={book.id}
              book={book}
              index={idx}
              pulledIndex={pulledIndex}
              onPress={() => {
                void Haptics.selectionAsync();
                if (pulledId === book.id) {
                  setPulledId(null);
                  setOpenBookId(book.id);
                } else {
                  setPulledId(book.id);
                }
              }}
            />
          ))}

          {/* Decorative Cozy Objects */}
          <View style={styles.decorRow}>
            <View style={styles.lantern}>
              <Ionicons name="flame" size={16} color="#FBBF24" />
            </View>
            <View style={styles.goalFrame}>
              <Text style={styles.goalNum}>{finishedCount}</Text>
              <Text style={styles.goalLabel}>of 12</Text>
            </View>
            <Image
              source={resolveMascotSource('padippu', 48)}
              style={styles.mascot}
              contentFit="contain"
            />
          </View>
        </ScrollView>
      </View>

      {/* Open Book 2-Page Spread Modal */}
      <BookOpenModal
        book={openBook}
        onClose={() => setOpenBookId(null)}
        onUpdate={(patch) => {
          if (!openBook) return;
          persist(books.map((b) => (b.id === openBook.id ? { ...b, ...patch } : b)));
        }}
        onEdit={openEdit}
        onDelete={(id) => persist(books.filter((b) => b.id !== id))}
      />

      {/* Add / Edit Book Modal */}
      <Modal visible={formOpen} transparent animationType="fade" onRequestClose={() => setFormOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setFormOpen(false)}>
          <Pressable style={styles.formCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.formHeading}>{editingId ? 'Edit Book' : 'Add Book to Shelf'}</Text>
            <TextInput
              style={styles.formInput}
              value={draftTitle}
              onChangeText={setDraftTitle}
              placeholder="Book title"
              placeholderTextColor="#9D877E"
            />
            <TextInput
              style={styles.formInput}
              value={draftAuthor}
              onChangeText={setDraftAuthor}
              placeholder="Author"
              placeholderTextColor="#9D877E"
            />
            <View style={styles.formRow}>
              <TextInput
                style={[styles.formInput, { flex: 1 }]}
                value={draftPages}
                onChangeText={setDraftPages}
                keyboardType="numeric"
                placeholder="Total pages"
                placeholderTextColor="#9D877E"
              />
              <TextInput
                style={[styles.formInput, { flex: 1 }]}
                value={draftCurrent}
                onChangeText={setDraftCurrent}
                keyboardType="numeric"
                placeholder="Current page"
                placeholderTextColor="#9D877E"
              />
            </View>
            <View style={styles.colorRow}>
              {COVER_COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setDraftColor(c)}
                  style={[
                    styles.colorDot,
                    { backgroundColor: c },
                    draftColor === c && styles.colorDotSelected,
                  ]}
                />
              ))}
            </View>
            <View style={styles.statusRow}>
              {COVER_PATTERNS.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setDraftPattern(p.id)}
                  style={[styles.statusChip, draftPattern === p.id && styles.statusChipActive]}
                >
                  <Text style={[styles.statusChipText, draftPattern === p.id && { color: '#FFFFFF' }]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.formInput}
              value={draftImageUrl}
              onChangeText={setDraftImageUrl}
              placeholder="Optional cover image URL (https://...)"
              placeholderTextColor="#9D877E"
              autoCapitalize="none"
            />
            <View style={styles.formRow}>
              <TouchableOpacity
                onPress={() => void handlePickCoverPhoto()}
                style={[styles.statusChip, { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 }]}
              >
                <Ionicons name="image-outline" size={14} color="#5D3D47" />
                <Text style={styles.statusChipText}>
                  {draftImageUrl ? 'Change Cover Photo' : 'Pick Cover Photo'}
                </Text>
              </TouchableOpacity>
              {draftImageUrl ? (
                <TouchableOpacity
                  onPress={() => setDraftImageUrl('')}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelText}>Remove</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.statusRow}>
              {(['reading', 'want', 'finished'] as const).map((st) => (
                <TouchableOpacity
                  key={st}
                  onPress={() => setDraftStatus(st)}
                  style={[styles.statusChip, draftStatus === st && styles.statusChipActive]}
                >
                  <Text style={[styles.statusChipText, draftStatus === st && { color: '#FFFFFF' }]}>
                    {st === 'want' ? 'Want' : st === 'reading' ? 'Reading' : 'Finished'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.formActions}>
              <TouchableOpacity onPress={() => setFormOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveBook} style={styles.saveBtn}>
                <Text style={styles.saveText}>{editingId ? 'Save' : 'Add to Shelf'}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      </View>

      <LibraryAnalyticsSections
        books={books}
        onStartBook={(b) => {
          persist(books.map((x) => (x.id === b.id ? { ...x, status: 'reading' } : x)));
        }}
        onOpenBook={(b) => setOpenBookId(b.id)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shelfContainer: {
    borderRadius: 22,
    backgroundColor: '#4A1C2B',
    borderWidth: 1,
    borderColor: '#6A2C40',
    overflow: 'hidden',
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#FAF4EA' },
  headerSub: { fontSize: 11.5, color: '#E7D3D9', marginTop: 1 },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topShelf: {
    borderBottomWidth: 9,
    borderBottomColor: '#36111D',
    paddingBottom: 12,
    paddingTop: 4,
  },
  topShelfRow: {
    paddingHorizontal: 16,
    gap: 18,
    alignItems: 'flex-end',
  },
  emptyShelfText: { fontSize: 12, color: '#E7D3D9', paddingVertical: 20 },
  featuredBookRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  featuredCover: {
    width: 78,
    height: 108,
    borderRadius: 8,
    padding: 8,
    justifyContent: 'flex-start',
    position: 'relative',
  },
  ribbon: {
    position: 'absolute',
    top: 0,
    right: 8,
    width: 8,
    height: 20,
    backgroundColor: '#E0523C',
  },
  featuredCoverTitle: { fontSize: 10.5, fontWeight: '800', color: '#FFFFFF', paddingRight: 10 },
  featuredMeta: { maxWidth: 112, paddingBottom: 4 },
  featuredTitle: { fontSize: 12.5, fontWeight: '800', color: '#FAF4EA' },
  featuredPages: { fontSize: 10.5, color: '#E7D3D9', marginTop: 2 },
  bottomShelf: {
    borderBottomWidth: 9,
    borderBottomColor: '#36111D',
    paddingTop: 58,
    paddingBottom: 10,
  },
  bottomShelfRow: {
    paddingHorizontal: 16,
    gap: 7,
    alignItems: 'flex-end',
    minHeight: 158,
  },
  spineSlot: { position: 'relative', alignItems: 'center' },
  pullTooltip: {
    position: 'absolute',
    top: -42,
    left: 0,
    zIndex: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#2A0E17',
    minWidth: 120,
  },
  pullTooltipTitle: { fontSize: 10.5, fontWeight: '800', color: '#FFFFFF' },
  pullTooltipSub: { fontSize: 9.5, color: '#E7D3D9' },
  spineBox: {
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
    overflow: 'hidden',
  },
  spineBandTop: { position: 'absolute', top: 7, left: 0, right: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  spineBandBot: { position: 'absolute', bottom: 7, left: 0, right: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  spineText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
    transform: [{ rotate: '90deg' }],
    width: 90,
    textAlign: 'center',
  },
  decorRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginLeft: 10 },
  lantern: {
    width: 24,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalFrame: {
    width: 48,
    height: 62,
    borderRadius: 6,
    backgroundColor: '#FAF4EA',
    borderWidth: 3,
    borderColor: '#C7A173',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalNum: { fontSize: 15, fontWeight: '900', color: '#331821' },
  goalLabel: { fontSize: 9, fontWeight: '700', color: '#7A5E56' },
  mascot: { width: 48, height: 48 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 8, 14, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  formCard: {
    borderRadius: 22,
    backgroundColor: '#FAF4EA',
    padding: 18,
    gap: 10,
  },
  formHeading: { fontSize: 16, fontWeight: '900', color: '#331821' },
  formInput: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DFD2C0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: '#331821',
  },
  formRow: { flexDirection: 'row', gap: 8 },
  colorRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', paddingVertical: 4 },
  colorDot: { width: 24, height: 24, borderRadius: 12 },
  colorDotSelected: { borderWidth: 2.5, borderColor: '#331821' },
  statusRow: { flexDirection: 'row', gap: 8 },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFE5D8',
  },
  statusChipActive: { backgroundColor: '#7A183B' },
  statusChipText: { fontSize: 12, fontWeight: '700', color: '#331821' },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelText: { fontSize: 13, fontWeight: '700', color: '#7A5E56' },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#7A183B',
  },
  saveText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
