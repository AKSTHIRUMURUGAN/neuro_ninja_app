import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { NINJA_ANIMATIONS } from '../assets/game-asset-registry';
import { blockerEngine } from '../services/blocker/blocker-engine';
import { parentalControlService } from '../services/guardian/parental-control-service';
import { syncEngine } from '../services/sync/sync-engine';
import { useNinjaAlert } from '../context/ninja-alert-context';

const CATEGORY_LABELS: Record<string, { title: string; color: string; hint: string }> = {
  ADULT_EXPLICIT: {
    title: 'ADULT & EXPLICIT BLOCKED',
    color: '#F87171',
    hint: 'Eyes on the mission, Shinobi! Safe Internet Guardian sealed this gate to protect your focus.',
  },
  MALWARE_PHISHING: {
    title: 'MALWARE & PHISHING SHIELD',
    color: '#FB923C',
    hint: 'This domain was flagged as unsafe. Stay inside the protected Dojo perimeter.',
  },
  VIOLENCE_HATE: {
    title: 'VIOLENCE & HARM FILTERED',
    color: '#FBBF24',
    hint: 'Blocked by your active Safe Internet content policy.',
  },
  CUSTOM: {
    title: 'CUSTOM GUARDIAN RULE',
    color: '#38BDF8',
    hint: 'Blocked by your custom Safe Internet blocklist or Parent Console.',
  },
};

export default function SafeBlockedScreen() {
  const params = useLocalSearchParams<{ domain?: string; category?: string }>();
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const domain = (params.domain || 'restricted-site.com').trim();
  const category = (params.category || 'ADULT_EXPLICIT').toUpperCase();
  const catMeta = CATEGORY_LABELS[category] ?? {
    title: 'SAFE INTERNET PROTECTED',
    color: '#00E699',
    hint: 'This site is blocked by NeuroNinja Safe Internet Guardian.',
  };

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [requesting, setRequesting] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.07, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  const handleReturnToDojo = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.replace('/focus/ghost-launcher' as any);
  };

  const handleAskParent = async () => {
    if (requesting || requestSent) return;
    setRequesting(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const [token, apiUrl] = await Promise.all([syncEngine.getAuthToken(), syncEngine.getApiUrl()]);
      if (!token) {
        showToast({
          title: 'Cloud Not Connected',
          message: 'Connect Cloud Sync to send access requests to the Web Parent Console.',
          type: 'warning',
          icon: 'cloud-off-outline',
        });
        return;
      }

      const res = await fetch(`${apiUrl}/api/parental-controls`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source: 'mobile',
          action: 'request_access',
          domain,
          category,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      setRequestSent(true);
      await parentalControlService.logAuditEvent(
        'settings_tamper_attempt',
        domain,
        `Requested parent access for ${domain} (${category})`
      );
      showToast({
        title: 'Request Sent to Parent',
        message: `${domain} is awaiting approval on neuroninja.vercel.app/parent-link`,
        type: 'success',
        icon: 'shield-check',
      });
    } catch (err: any) {
      showToast({
        title: 'Request Failed',
        message: err?.message || 'Could not reach Web Parent Console.',
        type: 'error',
        icon: 'alert-circle',
      });
    } finally {
      setRequesting(false);
    }
  };

  const handlePinUnlock = async () => {
    const valid = await parentalControlService.verifyParentPin(pinInput);
    if (!valid) {
      setPinError(true);
      setPinInput('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    blockerEngine.setGuardianCustomLists([domain], []);
    await parentalControlService.logAuditEvent(
      'parent_override',
      domain,
      `Parent PIN whitelisted ${domain} from Safe Internet Mascot Shield`
    );
    setShowPinModal(false);
    setPinInput('');
    showToast({
      title: 'Domain Allowed',
      message: `${domain} added to Safe Internet allowlist.`,
      type: 'success',
      icon: 'shield-check-outline',
    });
    router.replace('/focus/ghost-launcher' as any);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.badge}>
        <MaterialCommunityIcons name="shield-lock" size={14} color={catMeta.color} />
        <Text style={[styles.badgeText, { color: catMeta.color }]}>{catMeta.title}</Text>
      </View>

      <Animated.View style={[styles.mascotRing, { transform: [{ scale: pulseAnim }] }]}>
        <Image source={NINJA_ANIMATIONS.master} style={styles.mascotImg} resizeMode="contain" />
        <View style={styles.shieldPill}>
          <MaterialCommunityIcons name="shield-check" size={16} color="#070A11" />
          <Text style={styles.shieldPillText}>GUARDIAN</Text>
        </View>
      </Animated.View>

      <Text style={styles.title}>Hold Steady, Shinobi!</Text>
      <View style={styles.domainBox}>
        <Ionicons name="globe-outline" size={16} color="#94A3B8" />
        <Text style={styles.domainText} numberOfLines={1}>
          {domain}
        </Text>
      </View>
      <Text style={styles.subtitle}>{catMeta.hint}</Text>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleReturnToDojo} activeOpacity={0.85}>
          <MaterialCommunityIcons name="ninja" size={20} color="#070A11" />
          <Text style={styles.primaryBtnText}>Return to Safe Dojo</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryBtn, requestSent && styles.secondaryBtnDone]}
          onPress={() => void handleAskParent()}
          disabled={requesting || requestSent}
          activeOpacity={0.8}
        >
          {requesting ? (
            <ActivityIndicator size="small" color="#38BDF8" />
          ) : (
            <>
              <MaterialCommunityIcons
                name={requestSent ? 'check-circle' : 'account-supervisor'}
                size={18}
                color={requestSent ? '#00E699' : '#38BDF8'}
              />
              <Text style={[styles.secondaryBtnText, requestSent && { color: '#00E699' }]}>
                {requestSent ? 'Access Request Sent to Parent ✓' : 'Ask Parent for Access'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.pinLinkBtn}
          onPress={() => {
            setPinError(false);
            setShowPinModal(true);
          }}
        >
          <Ionicons name="key-outline" size={15} color="#94A3B8" />
          <Text style={styles.pinLinkText}>Parent PIN Override</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showPinModal} transparent animationType="fade" onRequestClose={() => setShowPinModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Enter Master Parent PIN</Text>
            <Text style={styles.modalSub}>Allow {domain} on this device</Text>
            <TextInput
              style={[styles.pinInput, pinError && { borderColor: '#F87171' }]}
              placeholder="4-digit PIN"
              placeholderTextColor="#64748B"
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              value={pinInput}
              onChangeText={(t) => {
                setPinInput(t);
                setPinError(false);
              }}
            />
            {pinError && <Text style={styles.pinErrText}>Incorrect Master PIN</Text>}
            <View style={styles.modalRow}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowPinModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirm} onPress={() => void handlePinUnlock()}>
                <Text style={styles.modalConfirmText}>Allow Domain</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070A11',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 24,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  mascotRing: {
    width: 156,
    height: 156,
    borderRadius: 78,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    borderWidth: 2,
    borderColor: 'rgba(0, 230, 153, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  mascotImg: {
    width: 114,
    height: 114,
  },
  shieldPill: {
    position: 'absolute',
    bottom: -10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00E699',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  shieldPillText: {
    color: '#070A11',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10,
  },
  domainBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 14,
    maxWidth: '90%',
  },
  domainText: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '700',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 28,
    maxWidth: 320,
  },
  actions: {
    width: '100%',
    gap: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#00E699',
    height: 52,
    borderRadius: 16,
  },
  primaryBtnText: {
    color: '#070A11',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    height: 48,
    borderRadius: 14,
  },
  secondaryBtnDone: {
    backgroundColor: 'rgba(0, 230, 153, 0.12)',
    borderColor: 'rgba(0, 230, 153, 0.4)',
  },
  secondaryBtnText: {
    color: '#38BDF8',
    fontSize: 14,
    fontWeight: '700',
  },
  pinLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  pinLinkText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 12,
  },
  modalTitle: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '800',
  },
  modalSub: {
    color: '#94A3B8',
    fontSize: 12,
  },
  pinInput: {
    backgroundColor: '#070A11',
    color: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    height: 48,
    paddingHorizontal: 14,
    fontSize: 18,
    letterSpacing: 6,
    textAlign: 'center',
  },
  pinErrText: {
    color: '#F87171',
    fontSize: 12,
    textAlign: 'center',
  },
  modalRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancel: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: '#CBD5E1',
    fontWeight: '700',
  },
  modalConfirm: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#00E699',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    color: '#070A11',
    fontWeight: '800',
  },
});
