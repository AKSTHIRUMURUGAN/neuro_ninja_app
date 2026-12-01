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

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (rawValue: string) => void;
}

export function QrScannerModal({ visible, onClose, onScanned }: QrScannerModalProps) {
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F1829',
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
  title: { color: '#F8FAFC', fontSize: 17, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBox: {
    height: 220,
    borderRadius: 14,
    backgroundColor: '#070A11',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  permText: { color: '#94A3B8', fontSize: 13, textAlign: 'center' },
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
    borderColor: '#00E699',
    borderRadius: 16,
  },
  orLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
    letterSpacing: 0.6,
  },
  manualRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#070A11',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  joinBtn: {
    backgroundColor: '#00E699',
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  joinBtnText: { color: '#070A11', fontWeight: '900', fontSize: 14 },
  primaryBtn: {
    backgroundColor: '#38BDF8',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  primaryBtnText: { color: '#070A11', fontWeight: '800', fontSize: 13 },
});
