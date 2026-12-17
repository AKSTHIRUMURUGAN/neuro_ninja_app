import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (rawValue: string) => void;
}

export function QrScannerModal({ visible, onClose, onScanned }: QrScannerModalProps) {
  const styles = useThemedStyles(createStyles);
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [scannedOnce, setScannedOnce] = useState(false);

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (scannedOnce || !data) return;
    setScannedOnce(true);
    onScanned(data);
    setTimeout(() => setScannedOnce(false), 1200);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Scan Parent Guardian QR</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#CBD5E1" />
            </TouchableOpacity>
          </View>

          {!permission?.granted ? (
            <View style={styles.permBox}>
              <Ionicons name="camera-outline" size={38} color="#38BDF8" />
              <Text style={styles.permText}>
                Camera permission is needed to scan the Parent Guardian QR code.
              </Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => void requestPermission()}>
                <Text style={styles.primaryBtnText}>Allow Camera</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.cameraWrap}>
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarCodeScanned}
              />
              <View style={styles.reticle} />
            </View>
          )}

          <Text style={styles.orLabel}>OR ENTER PAIRING CODE MANUALLY</Text>
          <View style={styles.manualRow}>
            <TextInput
              style={styles.input}
              value={manualCode}
              onChangeText={setManualCode}
              placeholder="e.g. NINJA-4821"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
            />
            <TouchableOpacity
              style={styles.joinBtn}
              onPress={() => {
                if (!manualCode.trim()) return;
                onScanned(manualCode.trim());
                setManualCode('');
              }}
            >
              <Text style={styles.joinBtnText}>Pair</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderColor: 'rgba(0,230,153,0.22)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { color: theme.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBox: {
    height: 220,
    borderRadius: 14,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  permText: { color: theme.textSecondary, fontSize: 13, textAlign: 'center' },
  cameraWrap: {
    height: 250,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: { width: '100%', height: '100%' },
  reticle: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderWidth: 2,
    borderColor: theme.primary,
    borderRadius: 16,
  },
  orLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
    letterSpacing: 0.6,
  },
  manualRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: theme.bg,
    color: theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  joinBtn: {
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  joinBtnText: { color: theme.bg, fontWeight: '900', fontSize: 14 },
  primaryBtn: {
    backgroundColor: theme.info,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  primaryBtnText: { color: theme.bg, fontWeight: '800', fontSize: 13 },
});
