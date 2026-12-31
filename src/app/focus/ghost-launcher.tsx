import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandLogo } from '../../components/ui/brand-logo';
import { SkyHeaderScene } from '../../components/cozy-widgets/SkyHeaderScene';
import { TodayCozyWidget } from '../../components/launcher/TodayCozyWidget';
import { GhostLauncherDock } from '../../components/launcher/GhostLauncherDock';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { CozyIcon } from '../../components/ui/CozyIcon';
import { CuteIcon } from '../../components/ui/CuteIcon';
import { searchNinjaModules } from '../../services/lifeos/module-registry';
import { hexToRgba } from '../../constants/theme';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinja } from '../../context/ninja-context';
import { useNinjaTheme } from '../../context/theme-context';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import {
  callContact,
  isContactPermissionGranted,
  openWhatsAppChat,
  requestContactsPermission,
  searchContacts,
  sendSmsToContact,
  type QuickContact,
} from '../../services/launcher/contact-search-service';
import {
  checkLauncherStatus,
  getRealtimeInstalledLauncherApps,
  launchApplication,
  openNormalLauncherSettings,
  promptSetDefaultLauncher,
  subscribeToPackageChanges,
} from '../../services/launcher/launcher-service';
import {
  DEFAULT_LAUNCHER_WALLPAPER,
  LAUNCHER_WALLPAPER_PRESETS,
  loadLauncherWallpaper,
  pickCustomLauncherWallpaper,
  resetLauncherWallpaper,
  resolveWallpaperDimOpacity,
  resolveWallpaperSource,
  saveLauncherWallpaper,
  WALLPAPER_DIM_LEVELS,
  type LauncherWallpaperConfig,
} from '../../services/launcher/launcher-wallpaper-service';
import { assistantController } from '../../services/voice/assistant-controller';
import {
  voiceService,
  type SttLanguageMode,
} from '../../services/voice/voice-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const STT_LANG_OPTIONS: { id: SttLanguageMode; label: string; sub: string }[] = [
  { id: 'auto', label: 'Auto Detect', sub: 'Hear Tamil, Hindi, English & more' },
  { id: 'en', label: 'English', sub: 'EN' },
  { id: 'ta', label: 'தமிழ்', sub: 'Tamil' },
  { id: 'hi', label: 'हिन्दी', sub: 'Hindi' },
  { id: 'te', label: 'తెలుగు', sub: 'Telugu' },
  { id: 'ml', label: 'മലയാളം', sub: 'Malayalam' },
  { id: 'kn', label: 'ಕನ್ನಡ', sub: 'Kannada' },
];

export interface GhostApp {
  id: string;
  packageName?: string;
  name: string;
  customName?: string;
  category: 'Communication' | 'Productivity' | 'Study' | 'Utility' | 'Media' | 'General';
  isFavorite: boolean;
  isHidden: boolean;
  delaySeconds?: number;
  iconBase64?: string | null;
}

function inferCategory(pkg: string, name: string): GhostApp['category'] {
  const p = (pkg + ' ' + name).toLowerCase();
  if (
    p.includes('whatsapp') ||
    p.includes('telegram') ||
    p.includes('signal') ||
    p.includes('message') ||
    p.includes('chat') ||
    p.includes('phone') ||
    p.includes('contact') ||
    p.includes('dialer')
  ) {
    return 'Communication';
  }
  if (
    p.includes('youtube') ||
    p.includes('netflix') ||
    p.includes('spotify') ||
    p.includes('camera') ||
    p.includes('gallery') ||
    p.includes('photo') ||
    p.includes('video') ||
    p.includes('music') ||
    p.includes('instagram') ||
    p.includes('tiktok')
  ) {
    return 'Media';
  }
  if (
    p.includes('note') ||
    p.includes('calendar') ||
    p.includes('todo') ||
    p.includes('keep') ||
    p.includes('clock') ||
    p.includes('calculator') ||
    p.includes('drive') ||
    p.includes('doc')
  ) {
    return 'Productivity';
  }
  if (
    p.includes('study') ||
    p.includes('learn') ||
    p.includes('book') ||
    p.includes('brain') ||
    p.includes('quiz') ||
    p.includes('read')
  ) {
    return 'Study';
  }
  if (
    p.includes('chrome') ||
    p.includes('browser') ||
    p.includes('settings') ||
    p.includes('map') ||
    p.includes('uber') ||
    p.includes('weather') ||
    p.includes('file')
  ) {
    return 'Utility';
  }
  return 'General';
}

type LauncherProfile = 'minimal' | 'deep_focus' | 'normal';
type ThemeMode = 'oled' | 'slate' | 'paper';

export default function GhostLauncherScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showAlert, showToast } = useNinjaAlert();
  const { settings, setGhostLauncherAsHome } = useNinja();
  const { theme: globalTheme } = useNinjaTheme();

  const [profile, setProfile] = useState<LauncherProfile>('minimal');
  const [theme, setTheme] = useState<ThemeMode>('oled');
  const [apps, setApps] = useState<GhostApp[]>([]);
  const [isLoadingApps, setIsLoadingApps] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [matchedContacts, setMatchedContacts] = useState<QuickContact[]>([]);
  const [hasContactsPermission, setHasContactsPermission] = useState<boolean>(true);
  const [wakeWordActive, setWakeWordActive] = useState(false);
  const [eyeShieldActive, setEyeShieldActive] = useState<boolean>(() => {
    if (Platform.OS !== 'android') return false;
    try {
      return blockerEngine.getEyeShieldConfig().enabled;
    } catch {
      return false;
    }
  });

  const handleToggleEyeShield = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (Platform.OS !== 'android') return;
    try {
      const current = blockerEngine.getEyeShieldConfig();
      const next = !current.enabled;
      blockerEngine.setEyeShieldConfig({
        ...current,
        enabled: next,
      });
      setEyeShieldActive(next);
      showToast({
        title: 'Eye Protection',
        message: next ? 'Grayscale overlay enabled' : 'Grayscale overlay disabled',
        type: next ? 'success' : 'info',
      });
    } catch {
      showAlert({
        title: 'Eye Protection',
        message: 'Unable to toggle Eye Protection overlay right now.',
      });
    }
  };

  // Check initial contact permission
  useEffect(() => {
    void (async () => {
      const granted = await isContactPermissionGranted();
      setHasContactsPermission(granted);
    })();
  }, []);

  // Fast Contact Search on search query changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!searchQuery.trim()) {
        setMatchedContacts([]);
        return;
      }
      void (async () => {
        const granted = await isContactPermissionGranted();
        setHasContactsPermission(granted);
        if (granted) {
          const results = await searchContacts(searchQuery);
          setMatchedContacts(results);
        }
      })();
    }, 120);
    return () => clearTimeout(timer);
  }, [searchQuery]);


  // Android Launcher State
  const [isDefaultLauncher, setIsDefaultLauncher] = useState<boolean>(false);
  const [isLauncherSupported, setIsLauncherSupported] = useState<boolean>(Platform.OS === 'android');
  const [notifFilterStatus, setNotifFilterStatus] = useState<{
    granted: boolean;
    connected: boolean;
    count: number;
  }>({ granted: true, connected: true, count: 0 });
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [wallpaper, setWallpaper] = useState<LauncherWallpaperConfig>(DEFAULT_LAUNCHER_WALLPAPER);
  const [pickingWallpaper, setPickingWallpaper] = useState<boolean>(false);
  const [showVoiceLangModal, setShowVoiceLangModal] = useState<boolean>(false);
  const [sttLangMode, setSttLangMode] = useState<SttLanguageMode>('auto');
  const [showGuidedModal, setShowGuidedModal] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  // App Renaming & Mindful Delay Modals
  const [renamingApp, setRenamingApp] = useState<GhostApp | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [delayConfigs, setDelayConfigs] = useState<Record<string, number>>({});
  const [mindfulDelayApp, setMindfulDelayApp] = useState<{
    app: GhostApp;
    countdown: number;
    initial: number;
  } | null>(null);
  const [appContextMenu, setAppContextMenu] = useState<GhostApp | null>(null);

  // Clock
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');

  // Hardware & Gesture BackHandler (Minimalist Phone Parity)
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const onBackPress = () => {
      if (showSettingsModal) {
        setShowSettingsModal(false);
        return true;
      }
      if (showGuidedModal) {
        setShowGuidedModal(false);
        return true;
      }
      if (renamingApp !== null) {
        setRenamingApp(null);
        return true;
      }
      if (mindfulDelayApp !== null) {
        setMindfulDelayApp(null);
        return true;
      }
      if (appContextMenu !== null) {
        setAppContextMenu(null);
        return true;
      }
      if (searchQuery.trim().length > 0) {
        setSearchQuery('');
        return true;
      }
      if (selectedCategory !== 'All') {
        setSelectedCategory('All');
        return true;
      }
      if (profile !== 'minimal') {
        setProfile('minimal');
        return true;
      }

      // If NeuroNinja is NOT the active home launcher, allow Back to return to Dojo/tabs
      if (!isDefaultLauncher && !settings.ghostLauncherAsHome) {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)' as any);
        }
        return true;
      }

      // Sitting on Minimal Home Desktop: a true launcher NEVER exits on Back press!
      return true;
    };

    const backSub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backSub.remove();
  }, [
    showSettingsModal,
    showGuidedModal,
    renamingApp,
    mindfulDelayApp,
    appContextMenu,
    searchQuery,
    selectedCategory,
    profile,
    isDefaultLauncher,
    settings.ghostLauncherAsHome,
    router,
  ]);

  // Mindful Delay Countdown Timer
  useEffect(() => {
    if (!mindfulDelayApp || mindfulDelayApp.countdown <= 0) return;
    const timer = setInterval(() => {
      setMindfulDelayApp((prev) => {
        if (!prev) return null;
        if (prev.countdown <= 1) {
          return { ...prev, countdown: 0 };
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mindfulDelayApp]);

  // Load Real Installed Applications (Optimized for 0ms Boot & ANR Prevention, auto-refreshed for newly installed apps)
  const loadInstalledApps = useCallback(async (forceRefresh = false) => {
    try {
      // Step 1: Instant hydration from persistent local cache on cold start
      if (!forceRefresh) {
        const cachedRaw = await AsyncStorage.getItem('@ghost_launcher_cached_apps_v3');
        if (cachedRaw) {
          try {
            const cachedList: GhostApp[] = JSON.parse(cachedRaw);
            if (cachedList && cachedList.length > 0) {
              setApps(cachedList);
              setIsLoadingApps(false);
            }
          } catch { }
        }
      }

      // Step 2: Fresh query from native LauncherApps + PackageManager(MATCH_ALL)
      const [installedApps, savedPrefsRaw] = await Promise.all([
        getRealtimeInstalledLauncherApps(),
        AsyncStorage.getItem('@ghost_launcher_user_prefs_v2'),
      ]);

      const savedPrefs = savedPrefsRaw
        ? JSON.parse(savedPrefsRaw)
        : { favorites: [], aliases: {}, hidden: [], delays: {} };

      if (savedPrefs.delays) {
        setDelayConfigs(savedPrefs.delays);
      }

      const builtInPortals: GhostApp[] = [
        {
          id: 'portal_study',
          packageName: 'builtin.study_portal',
          name: 'YouTube Study Mode (Shorts Blocked)',
          category: 'Study',
          isFavorite: true,
          isHidden: false,
        },
        {
          id: 'portal_arcade',
          packageName: 'builtin.dojo_brain',
          name: 'Ninja Brain Arcade',
          category: 'Study',
          isFavorite: true,
          isHidden: false,
        },
      ];

      const realAppItems: GhostApp[] = (installedApps || []).map((app) => ({
        id: app.packageName,
        packageName: app.packageName,
        name: app.name,
        customName: savedPrefs.aliases?.[app.packageName],
        category: inferCategory(app.packageName, app.name),
        isFavorite: savedPrefs.favorites?.includes(app.packageName) ?? false,
        isHidden: savedPrefs.hidden?.includes(app.packageName) ?? false,
        iconBase64: blockerEngine.getCachedIcon(app.packageName),
      }));

      const combinedApps = [...builtInPortals, ...realAppItems];
      setApps(combinedApps);
      setIsLoadingApps(false);

      // Lazily hydrate real Android app icons in the background without blocking boot
      if (Platform.OS === 'android') {
        void blockerEngine
          .getInstalledApps(true)
          .then((withIcons) => {
            if (!withIcons || withIcons.length === 0) return;
            const iconMap = new Map<string, string>();
            for (const item of withIcons) {
              if (item.packageName && item.iconBase64) {
                iconMap.set(item.packageName, item.iconBase64);
              }
            }
            if (iconMap.size === 0) return;
            setApps((prev) =>
              prev.map((a) => {
                const icon = a.packageName ? iconMap.get(a.packageName) : undefined;
                return icon && a.iconBase64 !== icon ? { ...a, iconBase64: icon } : a;
              })
            );
          })
          .catch(() => {});
      }
      void AsyncStorage.setItem('@ghost_launcher_cached_apps_v3', JSON.stringify(combinedApps));
    } catch (err) {
      console.warn('Failed to load installed apps for ghost launcher:', err);
      setIsLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadInstalledApps(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadInstalledApps]);

  // Clock tick
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
      );
      setDateStr(
        now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const savePreferences = async (
    updatedApps: GhostApp[],
    customDelays?: Record<string, number>
  ) => {
    try {
      const activeDelays = customDelays !== undefined ? customDelays : delayConfigs;
      const prefs = {
        favorites: updatedApps.filter((a) => a.isFavorite).map((a) => a.id),
        hidden: updatedApps.filter((a) => a.isHidden).map((a) => a.id),
        aliases: updatedApps.reduce<Record<string, string>>((acc, a) => {
          if (a.customName && a.customName.trim()) acc[a.id] = a.customName.trim();
          return acc;
        }, {}),
        delays: activeDelays,
      };
      await AsyncStorage.setItem('@ghost_launcher_user_prefs_v2', JSON.stringify(prefs));
    } catch (e) {
      console.warn('Failed to save ghost launcher prefs:', e);
    }
  };

  const handleSetDelay = async (pkgOrId: string, seconds: number) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const updated = { ...delayConfigs, [pkgOrId]: seconds };
    if (seconds <= 0) {
      delete updated[pkgOrId];
    }
    setDelayConfigs(updated);
    void savePreferences(apps, updated);
    setAppContextMenu(null);
  };

  useFocusEffect(
    useCallback(() => {
      // Auto-refresh installed apps so newly installed apps appear immediately
      void loadInstalledApps(true);
      const unsub = assistantController.onStatusChange(setWakeWordActive);
      void assistantController.armWakeWord();
      return () => {
        unsub();
      };
    }, [loadInstalledApps])
  );

  // Check launcher status, AppState resume, and real-time Android package install/uninstall watcher
  useEffect(() => {
    let isMounted = true;
    void checkLauncherStatus().then((status) => {
      if (isMounted) {
        setIsDefaultLauncher(status.isDefault);
        setIsLauncherSupported(status.isSupported);
      }
    });
    const refreshNotifStatus = () => {
      if (Platform.OS !== 'android') return;
      void Promise.all([
        blockerEngine.getNotificationListenerStatus(),
        blockerEngine.getSuppressedNotifications(),
      ]).then(([st, items]) => {
        if (isMounted) {
          setNotifFilterStatus({
            granted: st.granted,
            connected: st.connected,
            count: (items || []).length,
          });
        }
      }).catch(() => {});
    };
    refreshNotifStatus();

    const sub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void checkLauncherStatus().then((status) => {
          if (isMounted) {
            setIsDefaultLauncher(status.isDefault);
            setIsLauncherSupported(status.isSupported);
          }
        });
        refreshNotifStatus();
        void loadInstalledApps(true);
      }
    });

    const unsubPkg = subscribeToPackageChanges(() => {
      if (isMounted) {
        void loadInstalledApps(true);
      }
    });

    return () => {
      isMounted = false;
      sub.remove();
      unsubPkg();
    };
  }, [loadInstalledApps]);

  const handleLaunchApp = async (app: GhostApp, bypassDelay = false) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // 0ms PRE-FLIGHT BLOCK CHECK:
    // Intercept immediately before launching so sealed apps never open freely when Shield is armed!
    if (app.packageName && Platform.OS === 'android' && (settings.shieldActive || blockerEngine.isCurfewActive())) {
      const isBlocked = blockerEngine.isPackageBlocked(app.packageName);
      if (isBlocked) {
        router.push({
          pathname: '/blocked',
          params: {
            app: app.name,
            package: app.packageName,
            reason: blockerEngine.isCurfewActive() ? 'curfew' : 'opened',
          },
        });
        return;
      }
    }

    // Minimalist Phone Parity: Mindful Delay Cognitive Pause
    const delay = delayConfigs[app.packageName || app.id];
    if (delay && delay > 0 && !bypassDelay) {
      setMindfulDelayApp({ app, countdown: delay, initial: delay });
      return;
    }

    if (app.id === 'portal_study' || app.packageName === 'builtin.study_portal') {
      router.push('/focus/pomodoro' as any);
      return;
    }
    if (app.id === 'portal_arcade' || app.packageName === 'builtin.dojo_brain') {
      router.push('/lifeos/arena' as any);
      return;
    }
    if (app.packageName && Platform.OS === 'android') {
      // Inverted Accessibility Architecture:
      // Enable accessibility ONLY for designated short video apps right before launch!
      // All other apps keep accessibility OFF so Google Pay and UPI are never blocked.
      const shortVideoPackages = [
        'com.instagram.android',
        'com.google.android.youtube',
        'com.snapchat.android',
        'com.reddit.frontpage',
        'com.twitter.android',
        'com.facebook.katana',
        'com.zhiliaoapp.musically',
        'com.ss.android.ugc.trill',
      ];
      const isShortVideo =
        shortVideoPackages.includes(app.packageName) ||
        app.packageName.includes('instagram') ||
        app.packageName.includes('youtube');

      if (isShortVideo) {
        blockerEngine.setAccessibilityServiceEnabled(true);
      }

      const success = launchApplication(app.packageName);
      if (!success) {
        showToast({
          title: 'App Launch',
          message: `Could not open ${app.name}.`,
          type: 'error',
          icon: 'alert-circle-outline',
        });
      }
    }
  };

  const matchedLifeOsModules = useMemo(
    () => searchNinjaModules(searchQuery, 6),
    [searchQuery]
  );

  const filteredApps = useMemo(() => {
    let list = apps.filter((a) => !a.isHidden);

    if (profile === 'deep_focus') {
      list = list.filter((a) => a.isFavorite).slice(0, 3);
      return list;
    }

    // In Minimal Home mode, display curated favorites (max 5 rows) when NOT searching
    if (profile === 'minimal' && !searchQuery.trim() && selectedCategory === 'All') {
      const favs = list.filter((a) => a.isFavorite);
      if (favs.length > 0) {
        return favs.slice(0, 5);
      }
      return list.slice(0, 5);
    }

    // When NOT searching, filter by selected category
    if (!searchQuery.trim()) {
      if (selectedCategory === 'Favorites') {
        list = list.filter((a) => a.isFavorite);
      } else if (selectedCategory !== 'All') {
        list = list.filter((a) => a.category === selectedCategory);
      }
    }

    // When searching, sort strictly by industry-standard multi-tier relevance:
    // 1. Exact match on app name
    // 2. App name STARTS WITH query (e.g. "Play Store", "Play Games" for "play")
    // 3. Word in app name starts with query (e.g. "Google Play Store" -> "Play")
    // 4. App name contains query substring
    // 5. Custom nickname / alias contains query
    // 6. Category name contains query
    // 7. Package name contains query (e.g. FM Radio com.motorola.fmplayer -> lowest tier)
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase().trim();
      const scored: { app: GhostApp; score: number }[] = [];

      for (const a of list) {
        const rawName = (a.customName || a.name || '').toLowerCase();
        const pkg = (a.packageName || '').toLowerCase();
        const cat = (a.category || '').toLowerCase();

        let score = 0;
        if (rawName === q) {
          // Tier 1: Exact App Name
          score = 10000;
        } else if (rawName.startsWith(q)) {
          // Tier 2: Name starts with query
          score = 5000 + (100 - Math.min(90, rawName.length));
        } else {
          // Tier 3: Word in name starts with query ("Google Play Store" -> "Play")
          const words = rawName.split(/[\s\-_\.:\/]+/);
          const wordIndex = words.findIndex((w) => w.startsWith(q));
          if (wordIndex >= 0) {
            score = 3500 - (wordIndex * 50) + (100 - Math.min(90, rawName.length));
          } else if (rawName.includes(q)) {
            // Tier 4: App name contains substring
            const subIndex = rawName.indexOf(q);
            score = 2000 - Math.min(500, subIndex * 15);
          } else if (a.customName && a.customName.toLowerCase().includes(q)) {
            // Tier 5: Custom nickname contains query
            score = 1000;
          } else if (cat.includes(q)) {
            // Tier 6: Category matches query
            score = 500;
          } else if (pkg.includes(q) && q.length >= 2) {
            // Tier 7: Package matches query (e.g. com.motorola.fmplayer) -> lowest priority
            score = 50;
          }
        }

        if (score > 0) {
          scored.push({ app: a, score });
        }
      }

      // Sort by relevance score descending, then favorites, then alphabetical
      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.app.isFavorite !== a.app.isFavorite) {
          return (b.app.isFavorite ? 1 : 0) - (a.app.isFavorite ? 1 : 0);
        }
        return a.app.name.localeCompare(b.app.name);
      });

      return scored.map((item) => item.app);
    }

    return list;
  }, [apps, profile, selectedCategory, searchQuery]);

  const themeStyles = useMemo(() => {
    if (theme === 'paper') {
      return {
        bg: '#F4F4F5',
        text: '#18181B',
        subtext: '#71717A',
        border: '#E4E4E7',
        cardBg: '#FFFFFF',
        accent: globalTheme.primary,
      };
    }
    if (theme === 'slate') {
      return {
        bg: '#18181B',
        text: '#FAFAFA',
        subtext: '#A1A1AA',
        border: '#27272A',
        cardBg: '#27272A',
        accent: globalTheme.accent,
      };
    }
    return {
      bg: globalTheme.bg,
      text: globalTheme.textPrimary,
      subtext: globalTheme.textSecondary,
      border: globalTheme.cardBorder,
      cardBg: globalTheme.card,
      accent: globalTheme.primary,
    };
  }, [globalTheme, theme]);

  const handleStartSetDefault = () => {
    setShowGuidedModal(true);
  };

  const handleConfirmSetDefault = async () => {
    setShowGuidedModal(false);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await setGhostLauncherAsHome(true);
    const triggered = promptSetDefaultLauncher();
    if (!triggered) {
      openNormalLauncherSettings();
    }
  };

  const handleSwitchToNormalLauncher = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await setGhostLauncherAsHome(false);
    const opened = openNormalLauncherSettings();
    if (!opened) {
      showAlert({
        title: 'Default Apps',
        message: 'Open Android Settings > Apps > Default Apps > Home App to choose your standard phone launcher.',
        type: 'info',
        icon: 'cog-outline',
      });
    }
  };

  const toggleFavorite = async (id: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setApps((prev) => {
      const next = prev.map((app) =>
        app.id === id ? { ...app, isFavorite: !app.isFavorite } : app
      );
      void savePreferences(next);
      return next;
    });
  };

  const toggleHide = async (id: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setApps((prev) => {
      const next = prev.map((app) =>
        app.id === id ? { ...app, isHidden: !app.isHidden } : app
      );
      void savePreferences(next);
      return next;
    });
  };

  const handleStartRename = (app: GhostApp) => {
    setRenamingApp(app);
    setRenameInput(app.customName || app.name);
  };

  const handleSaveRename = async () => {
    if (!renamingApp) return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setApps((prev) => {
      const next = prev.map((app) =>
        app.id === renamingApp.id ? { ...app, customName: renameInput.trim() } : app
      );
      void savePreferences(next);
      return next;
    });
    setRenamingApp(null);
  };

  useEffect(() => {
    void loadLauncherWallpaper().then(setWallpaper);
    void voiceService.getSttLanguageMode().then(setSttLangMode);
  }, []);

  const handleSelectPresetWallpaper = useCallback(
    (presetId: string) => {
      void Haptics.selectionAsync();
      setWallpaper((prev) => {
        const next: LauncherWallpaperConfig = {
          ...prev,
          mode: 'preset',
          presetId,
        };
        void saveLauncherWallpaper(next);
        return next;
      });
    },
    []
  );

  const handleResetWallpaper = useCallback(() => {
    void Haptics.selectionAsync();
    void resetLauncherWallpaper(wallpaper).then(setWallpaper);
  }, [wallpaper]);

  const handlePickCustomWallpaper = useCallback(async () => {
    if (pickingWallpaper) return;
    setPickingWallpaper(true);
    try {
      const result = await pickCustomLauncherWallpaper(wallpaper);
      if (result.status === 'picked') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setWallpaper(result.config);
      } else if (result.status === 'denied' || result.status === 'unavailable') {
        showAlert({ title: 'Wallpaper', message: result.message });
      }
    } finally {
      setPickingWallpaper(false);
    }
  }, [pickingWallpaper, showAlert, wallpaper]);

  const wallpaperSource = useMemo(() => resolveWallpaperSource(wallpaper), [wallpaper]);
  const wallpaperDimOpacity = useMemo(
    () => resolveWallpaperDimOpacity(wallpaper.dimLevel),
    [wallpaper.dimLevel]
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: globalTheme.bg }]}>
      {wallpaperSource ? (
        <>
          <Image
            source={wallpaperSource}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            blurRadius={wallpaper.blurEnabled ? 6 : 0}
            onError={() => {
              void resetLauncherWallpaper(wallpaper).then(setWallpaper);
            }}
          />
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: globalTheme.isDark
                  ? `rgba(7, 10, 17, ${wallpaperDimOpacity})`
                  : `rgba(255, 248, 238, ${wallpaperDimOpacity})`,
              },
            ]}
          />
        </>
      ) : null}
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 98, paddingTop: 4 }}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. COMPACT SKY HEADER CARD (No app name text anywhere) */}
          <SkyHeaderScene eyeShieldActive={eyeShieldActive} height={148}>
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 14,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <CozyIcon name="ghost" size={90} variant="detail" bare />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: '#FFFFFF',
                      fontSize: 32,
                      fontWeight: '800',
                      letterSpacing: 0.3,
                      lineHeight: 36,
                    }}
                    numberOfLines={1}
                  >
                    {timeStr}
                  </Text>
                  <Text
                    style={{
                      color: 'rgba(255,255,255,0.88)',
                      fontSize: 13,
                      fontWeight: '600',
                      marginTop: 1,
                    }}
                    numberOfLines={1}
                  >
                    {dateStr}
                  </Text>
                  <Text
                    style={{
                      color: 'rgba(255,255,255,0.72)',
                      fontSize: 11,
                      fontWeight: '500',
                      marginTop: 1,
                    }}
                    numberOfLines={1}
                  >
                    {(() => {
                      const hr = new Date().getHours();
                      if (hr >= 5 && hr < 12) return 'Good morning, stay calm';
                      if (hr >= 12 && hr < 17) return 'Stay focused this afternoon';
                      if (hr >= 17 && hr < 21) return 'Unwind gently this evening';
                      return 'Calm night, sleep well';
                    })()}
                  </Text>
                </View>
              </View>

              {/* Top-Right: Eye, Bell (with status dot), Gear */}
              <View
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <TouchableOpacity
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    backgroundColor: eyeShieldActive
                      ? hexToRgba(globalTheme.primary, 0.35)
                      : 'rgba(255,255,255,0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={handleToggleEyeShield}
                  accessibilityLabel="Toggle Eye Protection"
                >
                  <Ionicons
                    name={eyeShieldActive ? 'eye-off' : 'eye'}
                    size={15}
                    color="#FFFFFF"
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={() => router.push('/notifications' as never)}
                  accessibilityLabel="Notification Filter"
                >
                  <Ionicons name="notifications-outline" size={15} color="#FFFFFF" />
                  <View
                    style={{
                      position: 'absolute',
                      top: 3,
                      right: 3,
                      width: 7,
                      height: 7,
                      borderRadius: 999,
                      backgroundColor:
                        notifFilterStatus.granted && notifFilterStatus.connected
                          ? globalTheme.primary
                          : globalTheme.danger,
                    }}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={() => setShowSettingsModal(true)}
                  accessibilityLabel="Launcher Settings"
                >
                  <Ionicons name="settings-outline" size={15} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          </SkyHeaderScene>

          {/* 2. TODAY COZY 2x2 WIDGET CARD */}
          <TodayCozyWidget dateLabel={dateStr} />

          {/* 3. CONDITIONAL DEFAULT HOME CARD (Hidden cleanly when Default Home is ON) */}
          {!isDefaultLauncher && isLauncherSupported && (
            <CozyGlassCard
              moduleColor={globalTheme.warning}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 12,
                marginBottom: 10,
                borderColor: hexToRgba(globalTheme.warning, 0.45),
                borderWidth: 1.25,
              }}
            >
              <CozyIcon name="ghost" size={44} bare />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: globalTheme.textPrimary,
                    fontSize: 14,
                    fontWeight: '800',
                  }}
                >
                  Default Home is Off
                </Text>
                <Text
                  style={{
                    color: globalTheme.textSecondary,
                    fontSize: 11,
                    lineHeight: 15,
                    marginTop: 1,
                  }}
                  numberOfLines={2}
                >
                  Set NeuroNinja as your home for a distraction-free start.
                </Text>
              </View>
              <TouchableOpacity
                style={{
                  backgroundColor: globalTheme.primary,
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 999,
                }}
                onPress={handleStartSetDefault}
                activeOpacity={0.85}
              >
                <Text
                  style={{
                    color: globalTheme.primaryText,
                    fontSize: 11.5,
                    fontWeight: '800',
                  }}
                >
                  Set as Default
                </Text>
                <View
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -1,
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: globalTheme.danger,
                  }}
                />
              </TouchableOpacity>
            </CozyGlassCard>
          )}

          {/* 4. SINGLE SEARCH BAR */}
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: globalTheme.glassSurface ?? globalTheme.card,
                borderColor: globalTheme.cardBorder,
                borderRadius: 16,
                marginBottom: 6,
                height: 44,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={globalTheme.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: globalTheme.textPrimary }]}
              placeholder="Search apps, ask Kage, or contacts..."
              placeholderTextColor={globalTheme.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="send"
              onSubmitEditing={() => {
                const q = searchQuery.trim();
                if (!q) return;
                if (filteredApps.length === 0 && matchedContacts.length === 0 && matchedLifeOsModules.length === 0) {
                  setSearchQuery('');
                  assistantController.triggerWithPrompt(q, 'Ghost Launcher');
                }
              }}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color={globalTheme.textMuted} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => assistantController.trigger('Ghost Launcher')}
              onLongPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setShowVoiceLangModal(true);
              }}
              delayLongPress={350}
              style={{
                marginLeft: 8,
                paddingHorizontal: wakeWordActive ? 8 : 4,
                paddingVertical: 3,
                borderRadius: 999,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: wakeWordActive ? globalTheme.primarySoft : 'transparent',
              }}
              accessibilityLabel="Voice Assistant (hold for language)"
              accessibilityHint="Tap to speak, hold to choose voice language"
            >
              <Ionicons
                name="mic"
                size={16}
                color={wakeWordActive ? globalTheme.primary : globalTheme.textSecondary}
              />
              {wakeWordActive ? (
                <Text style={{ color: globalTheme.primary, fontSize: 10, fontWeight: '800' }}>
                  Hi Ninja
                </Text>
              ) : null}
            </TouchableOpacity>
          </View>

          {/* Ask Kage directly with typed command */}
          {searchQuery.trim().length > 0 && (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => {
                const q = searchQuery.trim();
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSearchQuery('');
                assistantController.triggerWithPrompt(q, 'Ghost Launcher');
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                marginBottom: 8,
                paddingHorizontal: 13,
                paddingVertical: 10,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: globalTheme.cardBorder,
                backgroundColor: globalTheme.primarySoft,
              }}
            >
              <CuteIcon name="sparkle" size={17} color={globalTheme.primary} accentColor={globalTheme.warning} animated />
              <Text
                style={{
                  flex: 1,
                  fontSize: 13.5,
                  fontWeight: '700',
                  color: globalTheme.primary,
                }}
                numberOfLines={1}
              >
                Ask Kage: &ldquo;{searchQuery.trim()}&rdquo;
              </Text>
              <Ionicons name="arrow-forward" size={15} color={globalTheme.primary} />
            </TouchableOpacity>
          )}

          {/* 5. MINIMAL APPS LIST (Tight spacing, icons, NO tabs or category pills) */}
          {isLoadingApps ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={globalTheme.primary} />
              <Text style={[styles.emptyText, { color: globalTheme.textSecondary, marginTop: 8 }]}>
                Loading distraction-free drawer...
              </Text>
            </View>
          ) : filteredApps.length === 0 && matchedContacts.length === 0 && matchedLifeOsModules.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: globalTheme.textSecondary }]}>
                {searchQuery.trim().length > 0
                  ? `No apps, LifeOS modules, or contacts found matching "${searchQuery}"`
                  : 'No apps pinned yet'}
              </Text>
            </View>
          ) : null}

          {searchQuery.trim().length > 0 && matchedLifeOsModules.length > 0 && (
            <>
              <View style={styles.contactHeaderRow}>
                <Ionicons name="sparkles-outline" size={14} color={globalTheme.primary} />
                <Text style={[styles.contactHeaderText, { color: globalTheme.textMuted }]}>
                  LifeOS Modules ({matchedLifeOsModules.length})
                </Text>
              </View>
              {matchedLifeOsModules.map((mod) => (
                <TouchableOpacity
                  key={mod.id}
                  style={[
                    styles.appRow,
                    {
                      borderBottomColor: globalTheme.cardBorder,
                      paddingVertical: 10,
                    },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSearchQuery('');
                    router.push(mod.route as any);
                  }}
                >
                  <View style={{ marginRight: 12 }}>
                    <CozyIcon name={mod.clayIcon} size={34} bare />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.appName, { color: globalTheme.textPrimary }]}>
                      {mod.title}
                    </Text>
                    <Text
                      style={{
                        color: globalTheme.textMuted,
                        fontSize: 11.5,
                        marginTop: 1,
                      }}
                    >
                      {mod.subtitle}
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: globalTheme.primarySoft,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 999,
                      marginRight: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: globalTheme.primary,
                        fontSize: 10,
                        fontWeight: '800',
                      }}
                    >
                      LifeOS
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={globalTheme.textMuted} />
                </TouchableOpacity>
              ))}
            </>
          )}

          {searchQuery.trim().length > 0 &&
            filteredApps.length > 0 &&
            (matchedContacts.length > 0 || matchedLifeOsModules.length > 0 || !hasContactsPermission) && (
              <View style={styles.contactHeaderRow}>
                <Ionicons name="apps-sharp" size={14} color={globalTheme.textMuted} />
                <Text style={[styles.contactHeaderText, { color: globalTheme.textMuted }]}>
                  Applications ({filteredApps.length})
                </Text>
              </View>
            )}

          {filteredApps.map((app) => {
            const activeDelay = delayConfigs[app.packageName || app.id] || 0;
            const iconTint =
              app.category === 'Study'
                ? globalTheme.info
                : app.category === 'Productivity'
                  ? globalTheme.secondary ?? globalTheme.primary
                  : app.category === 'Media'
                    ? globalTheme.danger
                    : globalTheme.primary;
            const fallbackIcon =
              app.id === 'portal_study'
                ? 'play-box-outline'
                : app.id === 'portal_arcade'
                  ? 'gamepad-variant-outline'
                  : app.category === 'Study'
                    ? 'book-open-outline'
                    : app.category === 'Productivity'
                      ? 'note-text-outline'
                      : app.category === 'Communication'
                        ? 'chat-outline'
                        : 'apps';

            return (
              <View
                key={app.id}
                style={[
                  styles.appRow,
                  {
                    borderBottomColor: globalTheme.cardBorder,
                    paddingVertical: 10,
                    gap: 10,
                  },
                ]}
              >
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                  onPress={() => void handleLaunchApp(app)}
                  onLongPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                    setAppContextMenu(app);
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: hexToRgba(iconTint, globalTheme.isDark ? 0.22 : 0.14),
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {app.iconBase64 ? (
                      <Image
                        source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                        style={{ width: 26, height: 26, borderRadius: 6 }}
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name={fallbackIcon as any}
                        size={18}
                        color={iconTint}
                      />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.appName,
                        { color: globalTheme.textPrimary, fontSize: 15 },
                      ]}
                      numberOfLines={1}
                    >
                      {app.customName || app.name}
                    </Text>
                    <Text
                      style={[
                        styles.appCategory,
                        { color: globalTheme.textMuted, fontSize: 11.5 },
                      ]}
                      numberOfLines={1}
                    >
                      {app.customName ? `Original: ${app.name}` : app.category}
                      {activeDelay > 0 ? `  ·  ${activeDelay}s Delay` : ''}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.rowControls}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => void toggleFavorite(app.id)}
                  >
                    <Ionicons
                      name={app.isFavorite ? 'star' : 'star-outline'}
                      size={18}
                      color={app.isFavorite ? globalTheme.warning : globalTheme.textMuted}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => setAppContextMenu(app)}
                  >
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={16}
                      color={globalTheme.textMuted}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}

          {/* 2. CONTACTS BELOW APPS WHEN SEARCHING */}
          {searchQuery.trim().length > 0 && matchedContacts.length > 0 && (
            <View style={[styles.contactsContainer, { marginTop: filteredApps.length > 0 ? 16 : 4 }]}>
              <View style={styles.contactHeaderRow}>
                <Ionicons name="people-sharp" size={14} color={globalTheme.primary} />
                <Text style={[styles.contactHeaderText, { color: globalTheme.primary }]}>
                  Contacts ({matchedContacts.length})
                </Text>
              </View>

              {matchedContacts.map((contact) => (
                <View
                  key={contact.id}
                  style={[
                    styles.contactCard,
                    {
                      backgroundColor: globalTheme.glassSurface ?? globalTheme.card,
                      borderColor: globalTheme.cardBorder,
                    },
                  ]}
                >
                  <View style={styles.contactAvatarCircle}>
                    <Text style={styles.contactAvatarInitials}>{contact.initials}</Text>
                  </View>

                  <View style={styles.contactInfo}>
                    <Text
                      style={[styles.contactNameText, { color: globalTheme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {contact.name}
                    </Text>
                    <Text style={[styles.contactPhoneText, { color: globalTheme.textSecondary }]}>
                      {contact.phone}
                    </Text>
                  </View>

                  <View style={styles.contactActionButtons}>
                    <TouchableOpacity
                      style={[
                        styles.contactActionPill,
                        { backgroundColor: globalTheme.primarySoft },
                      ]}
                      onPress={() => void callContact(contact.phone)}
                      accessibilityLabel={`Call ${contact.name}`}
                    >
                      <Ionicons name="call" size={16} color={globalTheme.primary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.contactActionPill,
                        { backgroundColor: hexToRgba(globalTheme.primary, 0.16) },
                      ]}
                      onPress={() => void openWhatsAppChat(contact.phone)}
                      accessibilityLabel={`WhatsApp ${contact.name}`}
                    >
                      <MaterialCommunityIcons
                        name="whatsapp"
                        size={18}
                        color={globalTheme.primary}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.contactActionPill,
                        { backgroundColor: hexToRgba(globalTheme.info, 0.16) },
                      ]}
                      onPress={() => void sendSmsToContact(contact.phone)}
                      accessibilityLabel={`SMS ${contact.name}`}
                    >
                      <Ionicons name="chatbubble-ellipses" size={16} color={globalTheme.info} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Friendly Contact Permission Request Card */}
          {searchQuery.trim().length > 0 && !hasContactsPermission && (
            <View
              style={[
                styles.contactCard,
                {
                  backgroundColor: globalTheme.glassSurface ?? globalTheme.card,
                  borderColor: globalTheme.primary,
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  padding: 14,
                  gap: 10,
                  marginTop: filteredApps.length > 0 ? 16 : 4,
                  marginBottom: 12,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="people" size={18} color={globalTheme.primary} />
                <Text style={{ color: globalTheme.textPrimary, fontSize: 14, fontWeight: '700' }}>
                  Enable Contact Search
                </Text>
              </View>
              <Text style={{ color: globalTheme.textSecondary, fontSize: 12, lineHeight: 17 }}>
                Find contacts directly in the launcher to call or chat via WhatsApp. Contact data stays private on your phone.
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <TouchableOpacity
                  style={{
                    backgroundColor: globalTheme.primary,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 999,
                    alignItems: 'center',
                  }}
                  onPress={() => {
                    showAlert({
                      title: 'Contacts Access Disclosure',
                      message:
                        'NeuroNinja reads your contact names and phone numbers locally on your device solely to let you search and call contacts from Ghost Launcher. Your contacts are never uploaded or shared with any server.',
                      type: 'info',
                      buttons: [
                        { text: 'Not Now', style: 'cancel' },
                        {
                          text: 'Continue',
                          onPress: () => {
                            void (async () => {
                              const granted = await requestContactsPermission();
                              setHasContactsPermission(granted);
                              if (granted) {
                                const res = await searchContacts(searchQuery);
                                setMatchedContacts(res);
                              } else {
                                await Linking.openSettings();
                              }
                            })();
                          },
                        },
                      ],
                    });
                  }}
                >
                  <Text style={{ color: globalTheme.primaryText, fontSize: 12, fontWeight: '800' }}>
                    Allow Contacts Access
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* 6. ALL APPS CARD AT VERY LAST (No installed count badge) */}
          {!isLoadingApps && !searchQuery.trim() && (
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: globalTheme.glassSurface ?? globalTheme.card,
                borderWidth: 1,
                borderColor: globalTheme.cardBorder,
                borderRadius: 16,
                paddingHorizontal: 16,
                paddingVertical: 14,
                marginTop: 10,
              }}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setProfile((prev) => (prev === 'normal' ? 'minimal' : 'normal'));
              }}
              activeOpacity={0.75}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons
                  name={profile === 'normal' ? 'arrow-back' : 'grid-outline'}
                  size={18}
                  color={globalTheme.textPrimary}
                />
                <Text
                  style={{
                    color: globalTheme.textPrimary,
                    fontSize: 15,
                    fontWeight: '800',
                  }}
                >
                  {profile === 'normal' ? 'Back to Minimal Apps' : 'All Apps'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={globalTheme.textSecondary} />
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* 7. PRO BOTTOM DOCK (Camera · Photos · Dojo · Phone · Contacts) */}
        <GhostLauncherDock
          onOpenDojo={() => router.push('/(tabs)' as any)}
          onOpenBlocker={() => router.push('/(tabs)/blocklist' as any)}
          onOpenLifeLog={() => router.push('/lifeos/life-log' as any)}
        />
      </View>

      {/* Guided Walkthrough Modal for Setting Default Launcher */}
      <Modal
        visible={showGuidedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowGuidedModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.guidedModalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <View style={styles.guidedIconCircle}>
              <Ionicons name="phone-portrait-outline" size={32} color="#10B981" />
            </View>

            <Text style={[styles.guidedTitle, { color: themeStyles.text }]}>
              Set NeuroNinja as Default Launcher
            </Text>

            <Text style={[styles.guidedStep, { color: themeStyles.subtext }]}>
              1. Tap <Text style={{ fontWeight: 'bold', color: themeStyles.text }}>Continue</Text> below to open Android Default App settings.
            </Text>
            <Text style={[styles.guidedStep, { color: themeStyles.subtext }]}>
              2. Tap <Text style={{ fontWeight: 'bold', color: '#10B981' }}>NeuroNinja</Text> in the list.
            </Text>
            <Text style={[styles.guidedStep, { color: themeStyles.subtext }]}>
              3. Press Back to return. Swiping up or pressing Home will now return directly to this mindful launcher.
            </Text>

            <View style={styles.guidedActions}>
              <TouchableOpacity
                style={[styles.guidedCancelBtn, { borderColor: themeStyles.border }]}
                onPress={() => setShowGuidedModal(false)}
              >
                <Text style={{ color: themeStyles.subtext }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.guidedConfirmBtn, { backgroundColor: themeStyles.accent }]}
                onPress={() => void handleConfirmSetDefault()}
              >
                <Text
                  style={{
                    color: theme === 'paper' ? '#FFFFFF' : '#070A11',
                    fontWeight: 'bold',
                  }}
                >
                  Continue to Settings
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* App Renaming Modal */}
      <Modal
        visible={renamingApp !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRenamingApp(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: themeStyles.text }]}>Rename App</Text>
            <Text style={[styles.modalSub, { color: themeStyles.subtext }]}>
              Give this app a mindful alias to introduce cognitive friction.
            </Text>

            <TextInput
              style={[
                styles.modalInput,
                { color: themeStyles.text, borderColor: themeStyles.border },
              ]}
              value={renameInput}
              onChangeText={setRenameInput}
              placeholder="e.g. Mindless Feed"
              placeholderTextColor={themeStyles.subtext}
              autoFocus
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { borderColor: themeStyles.border }]}
                onPress={() => setRenamingApp(null)}
              >
                <Text style={{ color: themeStyles.subtext }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: themeStyles.accent }]}
                onPress={() => void handleSaveRename()}
              >
                <Text
                  style={{
                    color: theme === 'paper' ? '#FFFFFF' : '#070A11',
                    fontWeight: 'bold',
                  }}
                >
                  Save Alias
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Launcher Settings Modal (Minimalist Phone Experience) */}
      <Modal
        visible={showSettingsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSettingsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.settingsModalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <View style={styles.settingsModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <BrandLogo size={30} />
                <Text style={[styles.modalTitle, { color: themeStyles.text }]}>
                  Launcher Settings
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowSettingsModal(false)}>
                <Ionicons name="close" size={22} color={themeStyles.subtext} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {/* Default Home App (Minimalist launcher row — Niagara / Olauncher style) */}
              <View style={[styles.settingSection, { borderColor: themeStyles.border }]}>
                <Text style={[styles.settingSectionTitle, { color: themeStyles.accent }]}>
                  HOME APP
                </Text>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderRadius: 16,
                    backgroundColor: globalTheme.bgAlt,
                    borderWidth: 1,
                    borderColor: themeStyles.border,
                  }}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      backgroundColor: isDefaultLauncher
                        ? globalTheme.primarySoft
                        : globalTheme.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name={isDefaultLauncher ? 'checkmark-circle' : 'home-outline'}
                      size={20}
                      color={isDefaultLauncher ? globalTheme.primary : themeStyles.subtext}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: themeStyles.text }}>
                      Default home app
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: isDefaultLauncher ? globalTheme.primary : themeStyles.subtext,
                        marginTop: 1,
                      }}
                    >
                      {isDefaultLauncher ? 'NeuroNinja active' : 'Using system launcher'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={
                      isDefaultLauncher
                        ? () => {
                            void handleSwitchToNormalLauncher();
                          }
                        : handleStartSetDefault
                    }
                    style={{
                      paddingHorizontal: 13,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: isDefaultLauncher
                        ? globalTheme.surface
                        : globalTheme.primary,
                      borderWidth: isDefaultLauncher ? 1 : 0,
                      borderColor: themeStyles.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: isDefaultLauncher
                          ? themeStyles.text
                          : globalTheme.primaryText,
                      }}
                    >
                      {isDefaultLauncher ? 'Switch' : 'Set'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {!isDefaultLauncher ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      void handleSwitchToNormalLauncher();
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      paddingHorizontal: 4,
                      marginTop: 6,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="swap-horizontal" size={17} color={themeStyles.subtext} />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '600',
                          color: themeStyles.subtext,
                        }}
                      >
                        Change home app in Settings
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={themeStyles.subtext} />
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Wallpaper & Background */}
              <View
                style={[
                  styles.settingSection,
                  { borderColor: themeStyles.border, borderBottomWidth: 0 },
                ]}
              >
                <Text style={[styles.settingSectionTitle, { color: themeStyles.accent }]}>
                  WALLPAPER &amp; BACKGROUND
                </Text>
                <Text style={[styles.settingDesc, { color: themeStyles.subtext }]}>
                  Choose a calm built-in template or pick your own photo from the gallery.
                </Text>

                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[
                      styles.modalActionBtn,
                      {
                        flex: 1,
                        marginBottom: 0,
                        backgroundColor: globalTheme.primary,
                      },
                    ]}
                    disabled={pickingWallpaper}
                    onPress={() => {
                      void handlePickCustomWallpaper();
                    }}
                  >
                    {pickingWallpaper ? (
                      <ActivityIndicator size="small" color={globalTheme.primaryText} />
                    ) : (
                      <Ionicons name="images-outline" size={16} color={globalTheme.primaryText} />
                    )}
                    <Text
                      style={[styles.modalActionBtnText, { color: globalTheme.primaryText }]}
                    >
                      {pickingWallpaper ? 'Saving…' : 'Pick from Gallery'}
                    </Text>
                  </TouchableOpacity>

                  {wallpaper.mode !== 'theme' ? (
                    <TouchableOpacity
                      style={[
                        styles.modalSecondaryBtn,
                        {
                          marginTop: 0,
                          paddingHorizontal: 14,
                          borderColor: themeStyles.border,
                        },
                      ]}
                      onPress={handleResetWallpaper}
                    >
                      <Text style={[styles.secondaryBtnTitle, { color: themeStyles.text }]}>
                        Reset
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                >
                  {/* Theme Default Tile */}
                  <TouchableOpacity
                    onPress={handleResetWallpaper}
                    style={{
                      width: 68,
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <View
                      style={{
                        width: 68,
                        height: 92,
                        borderRadius: 12,
                        backgroundColor: globalTheme.bg,
                        borderWidth: wallpaper.mode === 'theme' ? 2.5 : 1,
                        borderColor:
                          wallpaper.mode === 'theme' ? globalTheme.primary : themeStyles.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons
                        name={wallpaper.mode === 'theme' ? 'checkmark-circle' : 'color-palette-outline'}
                        size={22}
                        color={wallpaper.mode === 'theme' ? globalTheme.primary : themeStyles.subtext}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 10, fontWeight: '600', color: themeStyles.subtext }}
                    >
                      Theme
                    </Text>
                  </TouchableOpacity>

                  {/* Bundled Wallpaper Presets */}
                  {LAUNCHER_WALLPAPER_PRESETS.map((preset) => {
                    const selected =
                      wallpaper.mode === 'preset' && wallpaper.presetId === preset.id;
                    return (
                      <TouchableOpacity
                        key={preset.id}
                        onPress={() => handleSelectPresetWallpaper(preset.id)}
                        style={{
                          width: 68,
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <View
                          style={{
                            width: 68,
                            height: 92,
                            borderRadius: 12,
                            overflow: 'hidden',
                            borderWidth: selected ? 2.5 : 1,
                            borderColor: selected ? globalTheme.primary : themeStyles.border,
                          }}
                        >
                          <Image
                            source={preset.source}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="cover"
                          />
                          {selected ? (
                            <View
                              style={{
                                position: 'absolute',
                                top: 4,
                                right: 4,
                                backgroundColor: globalTheme.primary,
                                borderRadius: 999,
                                width: 18,
                                height: 18,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Ionicons name="checkmark" size={12} color={globalTheme.primaryText} />
                            </View>
                          ) : null}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 10,
                            fontWeight: selected ? '700' : '600',
                            color: selected ? globalTheme.primary : themeStyles.subtext,
                          }}
                        >
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {wallpaper.mode !== 'theme' ? (
                  <View style={{ marginTop: 12, gap: 10 }}>
                    <View>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: themeStyles.subtext,
                          marginBottom: 6,
                        }}
                      >
                        READABILITY DIM OVERLAY
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {WALLPAPER_DIM_LEVELS.map((lvl) => {
                          const active = wallpaper.dimLevel === lvl.id;
                          return (
                            <TouchableOpacity
                              key={lvl.id}
                              onPress={() => {
                                void Haptics.selectionAsync();
                                setWallpaper((prev) => {
                                  const next: LauncherWallpaperConfig = {
                                    ...prev,
                                    dimLevel: lvl.id,
                                  };
                                  void saveLauncherWallpaper(next);
                                  return next;
                                });
                              }}
                              style={{
                                flex: 1,
                                paddingVertical: 7,
                                borderRadius: 10,
                                borderWidth: 1,
                                alignItems: 'center',
                                backgroundColor: active
                                  ? globalTheme.primarySoft
                                  : 'transparent',
                                borderColor: active
                                  ? globalTheme.primary
                                  : themeStyles.border,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: active ? '700' : '600',
                                  color: active ? globalTheme.primary : themeStyles.subtext,
                                }}
                              >
                                {lvl.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.toggleRow}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={[styles.toggleTitle, { color: themeStyles.text }]}>
                          Soft Blur
                        </Text>
                        <Text style={[styles.toggleSub, { color: themeStyles.subtext }]}>
                          Gently soften busy photos for calmer focus
                        </Text>
                      </View>
                      <Switch
                        value={wallpaper.blurEnabled}
                        onValueChange={(val) => {
                          setWallpaper((prev) => {
                            const next: LauncherWallpaperConfig = {
                              ...prev,
                              blurEnabled: val,
                            };
                            void saveLauncherWallpaper(next);
                            return next;
                          });
                        }}
                        trackColor={{ false: globalTheme.glassChipBg, true: globalTheme.primary }}
                        thumbColor="#FFFFFF"
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.closeModalBtn,
                { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
              ]}
              onPress={() => setShowSettingsModal(false)}
            >
              <Text style={{ color: themeStyles.text, fontWeight: '600' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Voice Language Quick Picker (Long-press Hi Ninja mic) */}
      <Modal
        visible={showVoiceLangModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowVoiceLangModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
              }}
            >
              <Text style={[styles.modalTitle, { color: themeStyles.text, marginBottom: 0 }]}>
                Voice Language
              </Text>
              <TouchableOpacity onPress={() => setShowVoiceLangModal(false)}>
                <Ionicons name="close" size={20} color={themeStyles.subtext} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 6 }}>
              {STT_LANG_OPTIONS.map((opt) => {
                const selected = sttLangMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    activeOpacity={0.8}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSttLangMode(opt.id);
                      void voiceService.setSttLanguageMode(opt.id);
                      setShowVoiceLangModal(false);
                      assistantController.triggerWithLanguage(opt.id, 'Ghost Launcher');
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 11,
                      paddingHorizontal: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      backgroundColor: selected
                        ? globalTheme.primarySoft
                        : globalTheme.bgAlt,
                      borderColor: selected ? globalTheme.primary : themeStyles.border,
                    }}
                  >
                    <View>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '700',
                          color: selected ? globalTheme.primary : themeStyles.text,
                        }}
                      >
                        {opt.label}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: themeStyles.subtext,
                          marginTop: 1,
                        }}
                      >
                        {opt.sub}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={globalTheme.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* App Context Menu Modal (Long Press / Ellipsis) */}
      <Modal
        visible={appContextMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAppContextMenu(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: themeStyles.text }]}>
              {appContextMenu?.customName || appContextMenu?.name}
            </Text>
            <Text style={[styles.modalSub, { color: themeStyles.subtext, marginBottom: 14 }]}>
              Mindful App Controls
            </Text>

            <TouchableOpacity
              style={[styles.contextRow, { borderColor: themeStyles.border }]}
              onPress={() => {
                if (appContextMenu) {
                  void toggleFavorite(appContextMenu.id);
                  setAppContextMenu(null);
                }
              }}
            >
              <Ionicons
                name={appContextMenu?.isFavorite ? 'star' : 'star-outline'}
                size={18}
                color="#F59E0B"
              />
              <Text style={[styles.contextText, { color: themeStyles.text }]}>
                {appContextMenu?.isFavorite ? 'Remove from Home Favorites' : 'Pin to Home Favorites'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.contextRow, { borderColor: themeStyles.border }]}
              onPress={() => {
                if (appContextMenu) {
                  const target = appContextMenu;
                  setAppContextMenu(null);
                  handleStartRename(target);
                }
              }}
            >
              <MaterialCommunityIcons name="pencil-outline" size={18} color={themeStyles.subtext} />
              <Text style={[styles.contextText, { color: themeStyles.text }]}>
                Rename (Mindful Alias)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.contextRow, { borderColor: themeStyles.border }]}
              onPress={() => {
                if (appContextMenu) {
                  void toggleHide(appContextMenu.id);
                  setAppContextMenu(null);
                }
              }}
            >
              <Ionicons name="eye-off-outline" size={18} color={themeStyles.subtext} />
              <Text style={[styles.contextText, { color: themeStyles.text }]}>
                Hide from App List
              </Text>
            </TouchableOpacity>

            <Text
              style={[
                styles.settingSectionTitle,
                { color: themeStyles.accent, marginTop: 14, marginBottom: 8 },
              ]}
            >
              MINDFUL LAUNCH DELAY
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {[0, 5, 10, 15].map((sec) => {
                const pkgKey = appContextMenu?.packageName || appContextMenu?.id || '';
                const isSelected = (delayConfigs[pkgKey] || 0) === sec;
                return (
                  <TouchableOpacity
                    key={sec}
                    style={[
                      styles.delayChip,
                      { borderColor: isSelected ? themeStyles.accent : themeStyles.border },
                      isSelected && { backgroundColor: 'rgba(0,230,153,0.12)' },
                    ]}
                    onPress={() => {
                      if (pkgKey) void handleSetDelay(pkgKey, sec);
                    }}
                  >
                    <Text
                      style={{
                        color: isSelected ? themeStyles.accent : themeStyles.subtext,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.modalBtn, { borderColor: themeStyles.border, alignSelf: 'stretch', alignItems: 'center' }]}
              onPress={() => setAppContextMenu(null)}
            >
              <Text style={{ color: themeStyles.subtext }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Mindful Launch Delay Modal (Minimalist Phone Parity) */}
      <Modal
        visible={mindfulDelayApp !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMindfulDelayApp(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.guidedModalBox,
              { backgroundColor: themeStyles.cardBg, borderColor: themeStyles.border },
            ]}
          >
            <View style={styles.guidedIconCircle}>
              <Ionicons name="hourglass-outline" size={32} color="#10B981" />
            </View>

            <Text style={[styles.guidedTitle, { color: themeStyles.text }]}>
              Mindful Pause
            </Text>
            <Text style={[styles.guidedStep, { color: themeStyles.subtext, textAlign: 'center' }]}>
              Take a deep breath. Do you truly want to open{' '}
              <Text style={{ color: themeStyles.text, fontWeight: '700' }}>
                {mindfulDelayApp?.app.customName || mindfulDelayApp?.app.name}
              </Text>
              ?
            </Text>

            <Text
              style={{
                fontSize: 44,
                fontWeight: '200',
                color: mindfulDelayApp?.countdown === 0 ? '#10B981' : themeStyles.text,
                marginVertical: 14,
              }}
            >
              {mindfulDelayApp?.countdown === 0 ? 'Ready' : `${mindfulDelayApp?.countdown}s`}
            </Text>

            <View style={styles.guidedActions}>
              <TouchableOpacity
                style={[styles.guidedCancelBtn, { borderColor: themeStyles.border }]}
                onPress={() => setMindfulDelayApp(null)}
              >
                <Text style={{ color: '#10B981', fontWeight: '700' }}>Stay Focused</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.guidedConfirmBtn,
                  {
                    backgroundColor:
                      mindfulDelayApp?.countdown === 0 ? themeStyles.accent : '#27272A',
                  },
                ]}
                disabled={mindfulDelayApp?.countdown !== 0}
                onPress={() => {
                  if (mindfulDelayApp) {
                    const target = mindfulDelayApp.app;
                    setMindfulDelayApp(null);
                    void handleLaunchApp(target, true);
                  }
                }}
              >
                <Text
                  style={{
                    color:
                      mindfulDelayApp?.countdown === 0
                        ? theme === 'paper'
                          ? '#FFFFFF'
                          : '#070A11'
                        : themeStyles.subtext,
                    fontWeight: 'bold',
                  }}
                >
                  Open App
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    marginBottom: 6,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandLogoWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E6FFF5',
    borderWidth: 1.5,
    borderColor: theme.primary,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandLogo: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  statusPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  brandRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  defaultBanner: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  defaultBannerContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  defaultBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  defaultBannerSub: {
    fontSize: 11,
    marginTop: 3,
    lineHeight: 15,
  },
  defaultBannerActions: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  setDefBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  setDefBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  topControlBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  profileButtonGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  profileTab: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  profileTabText: {
    fontSize: 11,
    fontWeight: '700',
  },
  themeToggle: {
    padding: 6,
    borderRadius: 8,
  },
  clockHeader: {
    marginTop: 6,
    alignItems: 'flex-start',
  },
  clockTime: {
    fontSize: 48,
    fontWeight: '200',
    letterSpacing: -1,
  },
  clockDate: {
    fontSize: 14,
    fontWeight: '400',
    marginTop: 2,
  },
  intentionQuote: {
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 6,
    lineHeight: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  categoryScroll: {
    height: 44,
    maxHeight: 44,
    marginVertical: 6,
    flexGrow: 0,
    flexShrink: 0,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  categoryPill: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  appList: {
    paddingVertical: 8,
    gap: 4,
  },
  contactsContainer: {
    marginBottom: 12,
    gap: 8,
  },
  contactHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  contactHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 24,
    borderWidth: 1,
    gap: 10,
  },
  contactAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  contactAvatarInitials: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.primary,
  },
  contactInfo: {
    flex: 1,
  },
  contactNameText: {
    fontSize: 14,
    fontWeight: '700',
  },
  contactPhoneText: {
    fontSize: 11,
    marginTop: 2,
  },
  contactActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactActionPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  appRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  appLaunchTarget: {
    flex: 1,
  },
  appName: {
    fontSize: 18,
    fontWeight: '300',
    letterSpacing: 0.3,
  },
  appCategory: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  rowControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    padding: 4,
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'android' ? 20 : 14,
    borderTopWidth: 0.5,
  },
  exitText: {
    fontSize: 13,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
    marginVertical: 6,
    lineHeight: 16,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginVertical: 14,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  guidedModalBox: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  guidedIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  guidedTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 14,
  },
  guidedStep: {
    fontSize: 13,
    lineHeight: 19,
    width: '100%',
    marginBottom: 8,
  },
  guidedActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    width: '100%',
  },
  guidedCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  guidedConfirmBtn: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  settingsModalBox: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  settingsModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 10,
  },
  settingSection: {
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  settingSectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  settingDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  modalActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 10,
  },
  modalActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  secondaryBtnTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryBtnSub: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  closeModalBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  drawerSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    marginBottom: 12,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  drawerSwitchText: {
    fontSize: 14,
    fontWeight: '600',
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  contextText: {
    fontSize: 14,
    fontWeight: '500',
  },
  delayChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
});
