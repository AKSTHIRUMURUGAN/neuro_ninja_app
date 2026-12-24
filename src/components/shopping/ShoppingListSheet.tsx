import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { ShoppingList } from '../../services/shopping/shopping-types';

interface ShoppingListSheetProps {
  visible: boolean;
  lists: ShoppingList[];
  activeListId: string;
  onClose: () => void;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string) => void;
  onRenameList: (listId: string, name: string) => void;
  onDeleteList: (listId: string) => void;
}

export function ShoppingListSheet({
  visible,
  lists,
  activeListId,
  onClose,
  onSelectList,
  onCreateList,
  onRenameList,
  onDeleteList,
}: ShoppingListSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [newListName, setNewListName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const handleCreate = () => {
    const clean = newListName.trim();
    if (!clean) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onCreateList(clean);
    setNewListName('');
    onClose();
  };

  const handleCommitRename = (listId: string) => {
    const clean = renameText.trim();
    if (clean) {
      onRenameList(listId, clean);
    }
    setRenamingId(null);
    setRenameText('');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.sheetTitle}>Your Shopping Lists</Text>
            <TouchableOpacity style={styles.closeIconBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listBody}>
            {lists.map((l) => {
              const total = l.items?.length ?? 0;
              const checked = l.items?.filter((i) => i.isChecked).length ?? 0;
              const isActive = l.listId === activeListId;
              const isRenaming = renamingId === l.listId;

              return (
                <View key={l.listId} style={[styles.listRow, isActive && styles.listRowActive]}>
                  {isRenaming ? (
                    <View style={styles.renameRow}>
                      <TextInput
                        style={styles.renameInput}
                        value={renameText}
                        onChangeText={setRenameText}
                        autoFocus
                        onSubmitEditing={() => handleCommitRename(l.listId)}
                        returnKeyType="done"
                      />
                      <TouchableOpacity
                        style={styles.iconAction}
                        onPress={() => handleCommitRename(l.listId)}
                      >
                        <Ionicons name="checkmark" size={18} color={theme.primary} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          onSelectList(l.listId);
                          onClose();
                        }}
                      >
                        <Text
                          style={[styles.listName, isActive && { color: theme.primary }]}
                          numberOfLines={1}
                        >
                          {l.name}
                        </Text>
                        <Text style={styles.listMeta}>
                          {total === 0 ? 'Empty list' : `${checked} of ${total} packed`}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.iconAction}
                        onPress={() => {
                          setRenamingId(l.listId);
                          setRenameText(l.name);
                        }}
                      >
                        <Ionicons name="create-outline" size={17} color={theme.textSecondary} />
                      </TouchableOpacity>
                      {lists.length > 1 && (
                        <TouchableOpacity
                          style={[styles.iconAction, { backgroundColor: hexToRgba(theme.danger, 0.1) }]}
                          onPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                            onDeleteList(l.listId);
                          }}
                        >
                          <Ionicons name="trash-outline" size={16} color={theme.danger} />
                        </TouchableOpacity>
                      )}
                      {isActive && (
                        <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
                      )}
                    </>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.createSection}>
            <Text style={styles.createLabel}>New List</Text>
            <View style={styles.createRow}>
              <TextInput
                style={styles.createInput}
                placeholder="e.g. Weekend BBQ, Supplements..."
                placeholderTextColor={theme.textMuted}
                value={newListName}
                onChangeText={setNewListName}
                onSubmitEditing={handleCreate}
                returnKeyType="done"
              />
              <TouchableOpacity
                style={[styles.createBtn, !newListName.trim() && { opacity: 0.45 }]}
                onPress={handleCreate}
                disabled={!newListName.trim()}
              >
                <Ionicons name="add" size={20} color={theme.primaryText} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
    },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 24,
      maxHeight: '78%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
    closeIconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listBody: { gap: 8, paddingBottom: 12 },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    listRowActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    listName: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    listMeta: { fontSize: 11.5, color: theme.textMuted, marginTop: 2 },
    iconAction: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    renameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    renameInput: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.primary,
      paddingHorizontal: 10,
      paddingVertical: 7,
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    createSection: {
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
      paddingTop: 12,
      gap: 6,
    },
    createLabel: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    createRow: { flexDirection: 'row', gap: 8 },
    createInput: {
      flex: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      color: theme.textPrimary,
    },
    createBtn: {
      width: 46,
      height: 46,
      borderRadius: 16,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
