import React, { useState } from 'react';
import {
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { PROFILE_AVATAR_OPTIONS } from './ProfileHeroCard';

interface ProfileEditSheetProps {
  visible: boolean;
  initialName: string;
  initialAvatar: string;
  googlePhotoUrl?: string | null;
  onClose: () => void;
  onSave: (name: string, avatarId: string) => Promise<void>;
}

export function ProfileEditSheet({
  visible,
  initialName,
  initialAvatar,
  googlePhotoUrl,
  onClose,
  onSave,
}: ProfileEditSheetProps) {
  if (!visible) return null;
  return (
    <ProfileEditInner
      key={`${initialName}_${initialAvatar}`}
      initialName={initialName}
      initialAvatar={initialAvatar}
      googlePhotoUrl={googlePhotoUrl}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

function ProfileEditInner({
  initialName,
  initialAvatar,
  googlePhotoUrl,
  onClose,
  onSave,
}: Omit<ProfileEditSheetProps, 'visible'>) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [saving, setSaving] = useState(false);

  const visibleAvatars = PROFILE_AVATAR_OPTIONS.filter(
    (a) => a.id !== 'google_photo' || Boolean(googlePhotoUrl)
  );

  const handleSave = async () => {
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      await onSave(name.trim(), avatar);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>SHINOBI PASSPORT</Text>
              <Text style={styles.title}>Edit Profile</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>DISPLAY NAME</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Your name or ninja alias"
            placeholderTextColor={theme.textMuted}
          />

          <Text style={styles.label}>CHOOSE AVATAR</Text>
          <View style={styles.avatarRow}>
            {visibleAvatars.map((av) => {
              const selected = avatar === av.id;
              return (
                <TouchableOpacity
                  key={av.id}
                  style={[styles.avatarTile, selected && styles.avatarTileActive]}
                  onPress={() => setAvatar(av.id)}
                >
                  {av.id === 'google_photo' && googlePhotoUrl ? (
                    <Image
                      source={{ uri: googlePhotoUrl }}
                      style={styles.avImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Image source={av.source} style={styles.avImg} resizeMode="contain" />
                  )}
                  <Text
                    style={[
                      styles.avLabel,
                      selected && { color: theme.primary, fontWeight: '800' },
                    ]}
                    numberOfLines={1}
                  >
                    {av.id === 'google_photo' ? 'Google' : av.label.split(' ')[0]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, (!name.trim() || saving) && { opacity: 0.5 }]}
            disabled={!name.trim() || saving}
            onPress={() => void handleSave()}
          >
            <Text style={styles.saveText}>{saving ? 'Saving...' : 'Save Passport'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      gap: 12,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    input: {
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    avatarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    avatarTile: {
      flex: 1,
      minWidth: '18%',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 4,
      borderRadius: 16,
      backgroundColor: theme.surface,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    avatarTileActive: {
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.1),
      borderColor: theme.primary,
    },
    avImg: { width: 42, height: 42, borderRadius: 21 },
    avLabel: { fontSize: 10, fontWeight: '600', color: theme.textSecondary },
    saveBtn: {
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 4,
    },
    saveText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
  });
