import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import type { ImageSourcePropType } from 'react-native';

export type LauncherWallpaperMode = 'theme' | 'preset' | 'custom';
export type WallpaperDimLevel = 'none' | 'soft' | 'medium' | 'strong';

export interface LauncherWallpaperPreset {
  id: string;
  label: string;
  source: ImageSourcePropType;
}

export interface LauncherWallpaperConfig {
  mode: LauncherWallpaperMode;
  presetId: string | null;
  customUri: string | null;
  dimLevel: WallpaperDimLevel;
  blurEnabled: boolean;
}

export const LAUNCHER_WALLPAPER_STORAGE_KEY = '@nn_launcher_wallpaper_v1';

export const DEFAULT_LAUNCHER_WALLPAPER: LauncherWallpaperConfig = {
  mode: 'theme',
  presetId: null,
  customUri: null,
  dimLevel: 'soft',
  blurEnabled: false,
};

export const LAUNCHER_WALLPAPER_PRESETS: LauncherWallpaperPreset[] = [
  {
    id: 'bamboo_mist',
    label: 'Bamboo Mist',
    source: require('../../../assets/alarm-wallpapers/wallpaper_bamboo_mist.png'),
  },
  {
    id: 'morning_forest',
    label: 'Morning Forest',
    source: require('../../../assets/alarm-wallpapers/wallpaper_morning_forest.png'),
  },
  {
    id: 'sakura_path',
    label: 'Sakura Path',
    source: require('../../../assets/alarm-wallpapers/wallpaper_sakura_path.png'),
  },
  {
    id: 'rainy_window',
    label: 'Rainy Window',
    source: require('../../../assets/alarm-wallpapers/wallpaper_rainy_window.png'),
  },
  {
    id: 'ninja_dawn',
    label: 'Ninja Dawn',
    source: require('../../../assets/alarm-wallpapers/wallpaper_ninja_dawn.png'),
  },
  {
    id: 'sunrise_ocean',
    label: 'Sunrise Ocean',
    source: require('../../../assets/alarm-wallpapers/wallpaper_sunrise_ocean.png'),
  },
  {
    id: 'ocean_cliff',
    label: 'Ocean Cliff',
    source: require('../../../assets/alarm-wallpapers/wallpaper_ocean_cliff.png'),
  },
  {
    id: 'starry_camp',
    label: 'Starry Camp',
    source: require('../../../assets/alarm-wallpapers/wallpaper_starry_camp.png'),
  },
  {
    id: 'temple_drums',
    label: 'Temple Drums',
    source: require('../../../assets/alarm-wallpapers/wallpaper_temple_drums.png'),
  },
  {
    id: 'cyber_tokyo',
    label: 'Cyber Tokyo',
    source: require('../../../assets/alarm-wallpapers/wallpaper_cyber_tokyo.png'),
  },
];

export const WALLPAPER_DIM_LEVELS: { id: WallpaperDimLevel; label: string; opacity: number }[] = [
  { id: 'none', label: 'None', opacity: 0 },
  { id: 'soft', label: 'Soft', opacity: 0.28 },
  { id: 'medium', label: 'Medium', opacity: 0.48 },
  { id: 'strong', label: 'Strong', opacity: 0.68 },
];

export function resolveWallpaperDimOpacity(level: WallpaperDimLevel): number {
  return WALLPAPER_DIM_LEVELS.find((d) => d.id === level)?.opacity ?? 0.28;
}

export function resolveWallpaperSource(
  config: LauncherWallpaperConfig
): ImageSourcePropType | null {
  if (config.mode === 'preset' && config.presetId) {
    return LAUNCHER_WALLPAPER_PRESETS.find((p) => p.id === config.presetId)?.source ?? null;
  }
  if (config.mode === 'custom' && config.customUri) {
    return { uri: config.customUri };
  }
  return null;
}

export async function loadLauncherWallpaper(): Promise<LauncherWallpaperConfig> {
  try {
    const raw = await AsyncStorage.getItem(LAUNCHER_WALLPAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_LAUNCHER_WALLPAPER;
    const parsed = JSON.parse(raw) as Partial<LauncherWallpaperConfig>;
    const mode: LauncherWallpaperMode =
      parsed.mode === 'preset' || parsed.mode === 'custom' ? parsed.mode : 'theme';
    const dimLevel: WallpaperDimLevel =
      parsed.dimLevel === 'none' ||
      parsed.dimLevel === 'soft' ||
      parsed.dimLevel === 'medium' ||
      parsed.dimLevel === 'strong'
        ? parsed.dimLevel
        : 'soft';

    const config: LauncherWallpaperConfig = {
      mode,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : null,
      customUri: typeof parsed.customUri === 'string' ? parsed.customUri : null,
      dimLevel,
      blurEnabled: Boolean(parsed.blurEnabled),
    };

    if (config.mode === 'custom' && config.customUri) {
      try {
        const f = new File(config.customUri);
        if (!f.exists) {
          return { ...config, mode: 'theme', customUri: null };
        }
      } catch {
        // Ignore stat errors and let Image onError handle fallback safely
      }
    }

    if (
      config.mode === 'preset' &&
      !LAUNCHER_WALLPAPER_PRESETS.some((p) => p.id === config.presetId)
    ) {
      return { ...config, mode: 'theme', presetId: null };
    }

    return config;
  } catch {
    return DEFAULT_LAUNCHER_WALLPAPER;
  }
}

export async function saveLauncherWallpaper(config: LauncherWallpaperConfig): Promise<void> {
  await AsyncStorage.setItem(LAUNCHER_WALLPAPER_STORAGE_KEY, JSON.stringify(config)).catch(() => {});
}

export async function resetLauncherWallpaper(
  prev?: LauncherWallpaperConfig
): Promise<LauncherWallpaperConfig> {
  if (prev?.customUri) {
    try {
      const f = new File(prev.customUri);
      if (f.exists) f.delete();
    } catch {}
  }
  const next: LauncherWallpaperConfig = {
    ...DEFAULT_LAUNCHER_WALLPAPER,
  };
  await saveLauncherWallpaper(next);
  return next;
}

export type PickWallpaperResult =
  | { status: 'picked'; config: LauncherWallpaperConfig }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'unavailable'; message: string };

export async function pickCustomLauncherWallpaper(
  current: LauncherWallpaperConfig
): Promise<PickWallpaperResult> {
  try {
    const { requireOptionalNativeModule } = await import('expo-modules-core');
    if (!requireOptionalNativeModule('ExponentImagePicker')) {
      return {
        status: 'unavailable',
        message:
          'This installed build does not include the native photo picker (ExponentImagePicker). Rebuild or update the app, or choose a built-in wallpaper template for now.',
      };
    }

    const ImagePicker = await import('expo-image-picker');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        status: 'denied',
        message: 'Allow photo library access to choose a custom launcher wallpaper.',
      };
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: false,
    });

    if (res.canceled || !res.assets?.[0]?.uri) {
      return { status: 'cancelled' };
    }

    const pickedUri = res.assets[0].uri;
    let storedUri = pickedUri;

    try {
      const dir = new Directory(Paths.document, 'launcher_wallpaper');
      if (!dir.exists) dir.create({ intermediates: true });

      const dest = new File(dir, `custom_${Date.now()}.jpg`);
      const src = new File(pickedUri);
      src.copy(dest);
      storedUri = dest.uri;

      // Remove previous custom wallpaper file to prevent storage buildup
      if (current.customUri && current.customUri !== storedUri) {
        try {
          const oldFile = new File(current.customUri);
          if (oldFile.exists) oldFile.delete();
        } catch {}
      }
    } catch (copyErr) {
      console.warn('[LauncherWallpaper] Failed to copy image to app storage:', copyErr);
      // Fall back to direct picked URI if copy is unsupported on platform
    }

    const next: LauncherWallpaperConfig = {
      ...current,
      mode: 'custom',
      customUri: storedUri,
    };
    await saveLauncherWallpaper(next);
    return { status: 'picked', config: next };
  } catch (err) {
    console.warn('[LauncherWallpaper] Image picker error:', err);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      status: 'unavailable',
      message: `Could not open photo picker: ${detail}. You can choose a built-in wallpaper template instead.`,
    };
  }
}
