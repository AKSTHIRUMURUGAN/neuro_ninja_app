import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, PermissionsAndroid, Platform } from 'react-native';

export const BLE_GATT_SERVICES = {
  HEART_RATE: '0000180d-0000-1000-8000-00805f9b34fb',
  BATTERY: '0000180f-0000-1000-8000-00805f9b34fb',
  PULSE_OXIMETER: '00001822-0000-1000-8000-00805f9b34fb',
} as const;

export const BLE_GATT_CHARS = {
  HEART_RATE_MEASUREMENT: '00002a37-0000-1000-8000-00805f9b34fb',
  BATTERY_LEVEL: '00002a19-0000-1000-8000-00805f9b34fb',
} as const;

export type BleReadiness = 'ready' | 'powered_off' | 'permission_denied' | 'unsupported';

export interface BleWatchDevice {
  id: string;
  name: string;
  rssi?: number | null;
  batteryPct?: number;
  liveBpm?: number;
  connected?: boolean;
  isKnownWatch?: boolean;
}

const WATCH_NAME_REGEX =
  /boat|wave|storm|xtend|crest|noise|colorfit|fire.?boltt|fastrack|boult|amazfit|zepp|mi\s?band|redmi|xiaomi|watch|garmin|polar|wahoo|coospo|fitbit|band|tracker|galaxy|pixel|coros|suunto/i;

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

  async ensureBluetoothReady(): Promise<BleReadiness> {
    const mgr = getBleManager();
    if (!mgr) return 'unsupported';

    if (Platform.OS === 'android') {
      try {
        if (Platform.Version >= 31) {
          const results = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          ]);
          const scanOk = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED;
          const connOk = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED;
          if (!scanOk || !connOk) return 'permission_denied';
        } else {
          const loc = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
          if (loc !== PermissionsAndroid.RESULTS.GRANTED) return 'permission_denied';
        }
      } catch {
        return 'permission_denied';
      }
    }

    try {
      const state = await mgr.state();
      if (state === 'PoweredOn') return 'ready';
      if (state === 'PoweredOff' || state === 'Resetting') return 'powered_off';
      if (state === 'Unauthorized') return 'permission_denied';
      return 'powered_off';
    } catch {
      return 'powered_off';
    }
  },

  async openBluetoothSettings(): Promise<void> {
    if (Platform.OS === 'android') {
      try {
        await Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS');
        return;
      } catch {
        // fallback below
      }
    }
    await Linking.openSettings().catch(() => {});
  },

  async scanForWatches(
    onDevice: (device: BleWatchDevice) => void,
    durationMs = 12000,
    options?: { includeAllNearby?: boolean }
  ): Promise<{ started: boolean; readiness?: BleReadiness; reason?: string }> {
    const readiness = await this.ensureBluetoothReady();
    if (readiness !== 'ready') {
      const msg =
        readiness === 'powered_off'
          ? 'Bluetooth is turned off. Turn on Bluetooth to scan watches.'
          : readiness === 'permission_denied'
            ? 'Allow Nearby Devices permission to scan watches.'
            : 'Bluetooth module is unavailable in this build.';
      return { started: false, readiness, reason: msg };
    }

    const mgr = getBleManager();
    const seen = new Set<string>();
    const includeAll = Boolean(options?.includeAllNearby);

    try {
      // Check already-connected standard HR devices first
      try {
        const connectedList = await mgr.connectedDevices([
          BLE_GATT_SERVICES.HEART_RATE,
          BLE_GATT_SERVICES.BATTERY,
        ]);
        for (const dev of connectedList ?? []) {
          if (!dev?.id || seen.has(dev.id)) continue;
          seen.add(dev.id);
          const nm = dev.name || dev.localName || 'Connected Watch';
          onDevice({
            id: dev.id,
            name: nm,
            rssi: -45,
            connected: true,
            isKnownWatch: true,
          });
        }
      } catch {
        // ignore connectedDevices failure on some OEMs
      }

      // Unfiltered scan catches boAt, Noise, Fire-Boltt, Amazfit, Xiaomi, Garmin, Polar, Wahoo
      mgr.startDeviceScan(
        null,
        { allowDuplicates: false },
        (error: any, dev: any) => {
          if (error || !dev?.id || seen.has(dev.id)) return;
          const rawName = (dev.name || dev.localName || '').trim();
          const isKnownWatch = Boolean(rawName && WATCH_NAME_REGEX.test(rawName));
          if (!includeAll && !isKnownWatch) return;
          seen.add(dev.id);
          onDevice({
            id: dev.id,
            name: rawName || 'Nearby BLE Device',
            rssi: dev.rssi ?? null,
            connected: false,
            isKnownWatch,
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
      return { started: true, readiness: 'ready' };
    } catch (e: any) {
      return { started: false, readiness: 'unsupported', reason: e?.message || 'Bluetooth scan failed.' };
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
