import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import {
  addDaysIso,
  buildUnlockIso,
  formatUnlockDisplay,
  isLetterUnlocked,
  type FutureLetter,
  type LetterFont,
  type LetterLockMode,
  type PaperStyle,
  type SealColor,
  type SealEmblem,
} from '../../types/future-letter';
import { realmApiClient } from '../../services/shinobi-realm/realm-api-client';
import { LetterStationerySheet } from './letter/LetterStationerySheet';
import { EnvelopeSealStage } from './letter/EnvelopeSealStage';
import { EnvelopeCard } from './letter/EnvelopeCard';
import { LetterOpenModal } from './letter/LetterOpenModal';

const STORAGE_KEY = '@nn_mobile_future_letters_v1';

export function MobileFutureLettersCard() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [letters, setLetters] = useState<FutureLetter[]>([]);
  const [title, setTitle] = useState('');
  const [salutation, setSalutation] = useState('Dear Future Me,');
  const [body, setBody] = useState('');
  const [signOff, setSignOff] = useState('Yours, Present Me');
  const [lockMode, setLockMode] = useState<LetterLockMode>('scheduled');
  const [unlockDate, setUnlockDate] = useState(() => addDaysIso(30));
  const [unlockAt, setUnlockAt] = useState<string | null>(() => buildUnlockIso(addDaysIso(30), 9, 0));
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('classic_cream');
  const [sealColor, setSealColor] = useState<SealColor>('crimson');
  const [sealEmblem, setSealEmblem] = useState<SealEmblem>('crest');
  const [fontStyle, setFontStyle] = useState<LetterFont>('classic_serif');
  const [ruledPaper, setRuledPaper] = useState(true);

  const [sealingLetter, setSealingLetter] = useState<FutureLetter | null>(null);
  const [readingLetter, setReadingLetter] = useState<FutureLetter | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLetters() {
      let localList: FutureLetter[] = [];
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as FutureLetter[];
          if (Array.isArray(parsed)) localList = parsed;
        } catch {}
      }
      if (active && localList.length > 0) setLetters(localList);

      try {
        const res = await realmApiClient.request<{ letters?: FutureLetter[] }>(
          'GET',
          '/api/future-letters'
        );
        if (active && res.ok && Array.isArray(res.data?.letters)) {
          const mergedMap = new Map<string, FutureLetter>();
          for (const item of res.data.letters) mergedMap.set(item.id, item);
          for (const item of localList) {
            if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
          }
          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
          setLetters(merged);
          void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        }
      } catch {
        // Offline or unauthenticated — keep local cache
      }
    }
    void loadLetters();
    return () => {
      active = false;
    };
  }, []);

  const persist = (next: FutureLetter[]) => {
    setLetters(next);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const handleSeal = () => {
    if (!body.trim()) return;
    const nextItem: FutureLetter = {
      id: `mltr-${Date.now()}`,
      title: title.trim() || 'Letter to Future Me',
      salutation: salutation.trim() || undefined,
      body: body.trim(),
      signOff: signOff.trim() || undefined,
      lockMode,
      unlockAt: lockMode === 'none' ? null : unlockAt,
      unlockDate: lockMode === 'none' ? '' : unlockDate,
      createdAt: new Date().toISOString().slice(0, 10),
      paperStyle,
      sealColor,
      sealEmblem,
      fontStyle,
      ruledPaper,
    };
    persist([nextItem, ...letters]);
    void realmApiClient.request('POST', '/api/future-letters', nextItem).catch(() => {});
    setTitle('');
    setBody('');
    setSealingLetter(nextItem);
  };

  return (
    <View style={styles.wrap}>
      <LetterStationerySheet
        title={title}
        salutation={salutation}
        body={body}
        signOff={signOff}
        lockMode={lockMode}
        unlockDate={unlockDate}
        unlockAt={unlockAt}
        paperStyle={paperStyle}
        sealColor={sealColor}
        sealEmblem={sealEmblem}
        fontStyle={fontStyle}
        ruledPaper={ruledPaper}
        onChangeTitle={setTitle}
        onChangeSalutation={setSalutation}
        onChangeBody={setBody}
        onChangeSignOff={setSignOff}
        onChangeLockMode={setLockMode}
        onChangeUnlock={(d, iso) => {
          setUnlockDate(d);
          setUnlockAt(iso);
        }}
        onChangePaperStyle={setPaperStyle}
        onChangeSealColor={setSealColor}
        onChangeSealEmblem={setSealEmblem}
        onChangeFontStyle={setFontStyle}
        onChangeRuledPaper={setRuledPaper}
        onSeal={handleSeal}
      />

      {letters.length > 0 ? (
        <View style={styles.mailboxHeader}>
          <Text style={[styles.mailboxLabel, { color: theme.textMuted }]}>
            SEALED MAILBOX ({letters.length})
          </Text>
        </View>
      ) : null}

      {letters.map((l) => {
        const unlocked = isLetterUnlocked(l);
        return (
          <EnvelopeCard
            key={l.id}
            letter={l}
            unlocked={unlocked}
            onPressOpen={(item) => setReadingLetter(item)}
            onPressLocked={(item) =>
              showToast({
                title: 'Wax Seal Intact',
                message: `Come back on ${formatUnlockDisplay(item)} to open this letter.`,
                type: 'info',
              })
            }
            onDelete={(id) => {
              persist(letters.filter((x) => x.id !== id));
              void realmApiClient
                .request('DELETE', `/api/future-letters/${encodeURIComponent(id)}`)
                .catch(() => {});
            }}
          />
        );
      })}

      <EnvelopeSealStage
        letter={sealingLetter}
        onComplete={() => {
          const done = sealingLetter;
          setSealingLetter(null);
          if (done) {
            showToast({
              title: done.lockMode === 'none' ? 'Keepsake Saved' : 'Envelope Sealed',
              message:
                done.lockMode === 'none'
                  ? 'Available to open anytime in your mailbox.'
                  : `Stored in your mailbox until ${formatUnlockDisplay(done)}`,
              type: 'success',
            });
          }
        }}
      />

      <LetterOpenModal
        letter={readingLetter}
        onClose={() => setReadingLetter(null)}
      />
    </View>
  );
}

const createStyles = (_theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 14 },
    mailboxHeader: { marginTop: 4 },
    mailboxLabel: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
    },
  });
