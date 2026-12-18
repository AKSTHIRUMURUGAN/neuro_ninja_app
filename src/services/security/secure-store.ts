import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Stores a sensitive value in hardware-backed SecureStore when available,
 * falling back to AsyncStorage only on platforms without SecureStore (e.g. web).
 */
export async function setSecureItem(key: string, value: string): Promise<void> {
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      await SecureStore.setItemAsync(safeKey, value);
      await AsyncStorage.removeItem(key).catch(() => {});
      return;
    }
  } catch {
    // Fallback below if SecureStore is unavailable
  }
  await AsyncStorage.setItem(key, value);
}

/**
 * Reads a sensitive value from SecureStore, transparently migrating any legacy
 * plaintext AsyncStorage entry into SecureStore on first read.
 */
export async function getSecureItem(key: string): Promise<string | null> {
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      const existing = await SecureStore.getItemAsync(safeKey);
      if (existing !== null) return existing;
      const legacy = await AsyncStorage.getItem(key);
      if (legacy !== null) {
        await SecureStore.setItemAsync(safeKey, legacy);
        await AsyncStorage.removeItem(key).catch(() => {});
        return legacy;
      }
      return null;
    }
  } catch {
    // Fallback below
  }
  return AsyncStorage.getItem(key);
}

export async function deleteSecureItem(key: string): Promise<void> {
  const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const available = await SecureStore.isAvailableAsync();
    if (available) {
      await SecureStore.deleteItemAsync(safeKey).catch(() => {});
    }
  } catch {
    // ignore
  }
  await AsyncStorage.removeItem(key).catch(() => {});
}

export async function generateRandomHex(byteLength = 32): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(byteLength);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSecureUuid(): string {
  return Crypto.randomUUID();
}

export async function hashSecretWithSalt(secret: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || (await generateRandomHex(16));
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${secret}`
  );
  return `sha256$${salt}$${digest}`;
}

export async function verifySecretHash(candidate: string, stored: string): Promise<boolean> {
  if (stored.startsWith('sha256$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedDigest] = parts;
    const actual = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${salt}:${candidate}`
    );
    if (actual.length !== expectedDigest.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) {
      diff |= actual.charCodeAt(i) ^ expectedDigest.charCodeAt(i);
    }
    return diff === 0;
  }
  // Legacy plaintext fallback for migration only
  return candidate === stored;
}
