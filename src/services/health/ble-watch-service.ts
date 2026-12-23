import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const BLE_GATT_SERVICES = {
  HEART_RATE: '0000180d-0000-1000-8000-00805f9b34fb',
  BATTERY: '0000180f-0000-1000-8000-00805f9b34fb',
  PULSE_OXIMETER: '00001822-0000-1000-8000-00805f9b34fb',
} as const;

export const BLE_GATT_CHARS = {
  HEART_RATE_MEASUREMENT: '00002a37-0000-1000-8000-00805f9b34fb',
  BATTERY_LEVEL: '00002a19-0000-1000-8000-00805f9b34fb',
} as const;

export interface BleWatchDevice {
  id: string;
  name: string;
  rssi?: number | null;
  batteryPct?: number;
  liveBpm?: number;
  connected?: boolean;
}

const PAIRED_KEY = '@neuroninja_ble_watch_paired_v1';

let cachedBleLib: any = undefined;
let managerInstance: any = null;

function loadNativeBle(): any {
  if (Platform.OS === 'web') return null;
  if (cachedBleLib !== undefined) return cachedBleLib;
  try {
    // Lazy require so JS bundle works cleanly before native BLE rebuild
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedBleLib = require('react-native-ble-plx');
  } catch {
    cachedBleLib = null;
  }
  return cachedBleLib;
}

function getBleManager(): any {
  const lib = loadNativeBle();
  if (!lib?.BleManager) return null;
  if (!managerInstance) {
    managerInstance = new lib.BleManager();
  }
  return managerInstance;
}

/**
 * Decodes Bluetooth SIG Heart Rate Measurement (0x2A37) from raw bytes.
 * Bit 0 of flags indicates UINT8 (0) vs UINT16 (1) BPM format.
 */
export function parseHeartRateBytes(bytes: number[]): number | null {
  if (!bytes || bytes.length < 2) return null;
  const flags = bytes[0];
  const is16Bit = (flags & 0x01) === 1;
  if (is16Bit) {
    if (bytes.length < 3) return null;
    return bytes[1] + (bytes[2] << 8);
  }
  return bytes[1];
}

function decodeBase64ToBytes(b64: string): number[] {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/=+$/, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const val = chars.indexOf(clean[i]);
    if (val < 0) continue;
    buffer = (buffer << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return out;
}

export const bleWatchService = {
  isNativePackageInstalled(): boolean {
    return Boolean(loadNativeBle());
  },

  async getSavedDevice(): Promise<BleWatchDevice | null> {
    try {
      const raw = await AsyncStorage.getItem(PAIRED_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as BleWatchDevice;
    } catch {
      return null;
    }
  },

  async saveDevice(device: BleWatchDevice | null): Promise<void> {
    if (!device) {
      await AsyncStorage.removeItem(PAIRED_KEY);
      return;
    }
    await AsyncStorage.setItem(PAIRED_KEY, JSON.stringify(device));
  },

  async scanForWatches(
    onDevice: (device: BleWatchDevice) => void,
    durationMs = 8000
  ): Promise<{ started: boolean; reason?: string }> {
    const mgr = getBleManager();
    if (!mgr) {
      return {
        started: false,
        reason: 'Install react-native-ble-plx & rebuild APK to scan Bluetooth watches.',
      };
    }
    const seen = new Set<string>();
    try {
      mgr.startDeviceScan(
        [BLE_GATT_SERVICES.HEART_RATE],
        { allowDuplicates: false },
        (error: any, dev: any) => {
          if (error || !dev?.id || seen.has(dev.id)) return;
          seen.add(dev.id);
          onDevice({
            id: dev.id,
            name: dev.name || dev.localName || 'BLE Heart Rate Watch',
            rssi: dev.rssi ?? null,
            connected: false,
          });
        }
      );
      setTimeout(() => {
        try {
          mgr.stopDeviceScan();
        } catch {
          // ignore stop errors
        }
      }, durationMs);
      return { started: true };
    } catch (e: any) {
      return { started: false, reason: e?.message || 'Bluetooth scan failed.' };
    }
  },

  stopScan(): void {
    const mgr = getBleManager();
    if (!mgr) return;
    try {
      mgr.stopDeviceScan();
    } catch {
      // ignore
    }
  },

  async connectAndMonitorHr(
    deviceId: string,
    deviceName: string,
    onBpm: (bpm: number) => void
  ): Promise<{ connected: boolean; batteryPct?: number; reason?: string }> {
    const mgr = getBleManager();
    if (!mgr) {
      return { connected: false, reason: 'BLE native module not installed.' };
    }
    try {
      const device = await mgr.connectToDevice(deviceId);
      await device.discoverAllServicesAndCharacteristics();

      let batteryPct: number | undefined;
      try {
        const batChar = await device.readCharacteristicForService(
          BLE_GATT_SERVICES.BATTERY,
          BLE_GATT_CHARS.BATTERY_LEVEL
        );
        if (batChar?.value) {
          const bytes = decodeBase64ToBytes(batChar.value);
          if (bytes.length > 0) batteryPct = bytes[0];
        }
      } catch {
        // battery service optional
      }

      device.monitorCharacteristicForService(
        BLE_GATT_SERVICES.HEART_RATE,
        BLE_GATT_CHARS.HEART_RATE_MEASUREMENT,
        (err: any, char: any) => {
          if (err || !char?.value) return;
          const bpm = parseHeartRateBytes(decodeBase64ToBytes(char.value));
          if (bpm && bpm >= 25 && bpm <= 240) onBpm(bpm);
        }
      );

      await this.saveDevice({
        id: deviceId,
        name: deviceName,
        batteryPct,
        connected: true,
      });

      return { connected: true, batteryPct };
    } catch (e: any) {
      return { connected: false, reason: e?.message || 'Could not connect to device.' };
    }
  },

  async disconnect(deviceId?: string): Promise<void> {
    const mgr = getBleManager();
    if (mgr && deviceId) {
      try {
        await mgr.cancelDeviceConnection(deviceId);
      } catch {
        // ignore
      }
    }
    await this.saveDevice(null);
  },
};
