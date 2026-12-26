import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Platform,
  PermissionsAndroid,
  AppState,
  Modal,
  TextInput,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CozyIcon } from '../../components/ui/CozyIcon';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { launchApplication } from '../../services/launcher/launcher-service';
import { sanitizeDopamineAlert } from '../../services/notifications/notification-firewall';
import { financeIngestionEngine } from '../../services/finance/finance-ingestion-engine';
import { AppIcon } from '../../components/ui/app-icon';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { telemetry } from '../../services/telemetry/telemetry-service';
import {
  buildTodayNotificationAnalysis,
  classifyVaultNotification,
  extractOtpCode,
  groupNotificationsByApp,
  deduplicateNotifications,
  isFinancialNotification,
  paginateList,
  AppNotificationGroup,
  type VaultNotificationCategory,
} from '../../services/notifications/notification-grouper';
import { AppNotificationGroupCard } from '../../components/notifications/app-notification-group-card';
import type { SuppressedNotification, AndroidBlockableApp } from 'expo-app-blocker';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function NotificationIntelligenceScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({
    fallbackRoute: '/focus/ghost-launcher',
  });
  const { showToast } = useNinjaAlert();

  // Screen Loading & Pagination State
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [page, setPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'grouped' | 'stream'>('grouped');
  const [expandedPackages, setExpandedPackages] = useState<Set<string>>(new Set());

  // Native Service State
  const [isListenerGranted, setIsListenerGranted] = useState<boolean>(true);
  const [isListenerConnected, setIsListenerConnected] = useState<boolean>(true);
  const [postNotifGranted, setPostNotifGranted] = useState<boolean>(true);
  const [showPermModal, setShowPermModal] = useState<boolean>(false);
  const [permPromptDismissed, setPermPromptDismissed] = useState<boolean>(false);
  const [filterEnabled, setFilterEnabled] = useState<boolean>(true);
  const [suppressAllNonVip, setSuppressAllNonVip] = useState<boolean>(true);
  const [dopamineObfuscation, setDopamineObfuscation] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<SuppressedNotification[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedAppFilter, setSelectedAppFilter] = useState<string>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'all' | VaultNotificationCategory>('all');
  const [analysisExpanded, setAnalysisExpanded] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // VIP Whitelist State
  const [vipPackages, setVipPackages] = useState<string[]>([]);
  const [showVipModal, setShowVipModal] = useState<boolean>(false);
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [vipSearchQuery, setVipSearchQuery] = useState<string>('');

  const fetchVaultData = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setIsInitialLoading(false);
      return;
    }
    try {
      const [status, permStatus, items, isFiltering, isAllNonVip, vips] = await Promise.all([
        blockerEngine.getNotificationListenerStatus(),
        blockerEngine.checkPermissions(),
        blockerEngine.getSuppressedNotifications(),
        Promise.resolve(blockerEngine.isNotificationFilterEnabled()),
        Promise.resolve(blockerEngine.isSuppressAllNonVip()),
        Promise.resolve(blockerEngine.getVipPackages()),
      ]);
      const canPost = permStatus.details?.platform === 'android' ? permStatus.details.notifications : true;
      setPostNotifGranted(canPost);
      setIsListenerGranted(status.granted);
      setIsListenerConnected(status.connected);
      telemetry.setUserProperties({
        has_notif_filter: status.granted && status.connected && isFiltering,
      });
      if (!status.granted && !permPromptDismissed) {
        setShowPermModal(true);
      } else if (status.granted) {
        setShowPermModal(false);
      }
      if (canPost && status.granted && status.connected) {
        blockerEngine.refreshConsolidatedNotification();
      }
      setNotifications(deduplicateNotifications(items || []));
      setFilterEnabled(isFiltering);
      setSuppressAllNonVip(isAllNonVip);
      setVipPackages(vips || []);
      void financeIngestionEngine.syncNativeFinanceNotifications().catch(() => {});
    } catch (e) {
      console.warn('[NotificationVault] Failed to load native data:', e);
    } finally {
      setIsInitialLoading(false);
    }
  }, [permPromptDismissed]);

  useEffect(() => {
    let isSubscribed = true;
    const load = async () => {
      await fetchVaultData();
    };
    void load();

    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && isSubscribed) {
        void fetchVaultData();
      }
    });

    return () => {
      isSubscribed = false;
      sub.remove();
    };
  }, [fetchVaultData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setPage(1);
    await fetchVaultData();
    setIsRefreshing(false);
  };

  const handleOpenListenerSettings = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    blockerEngine.openNotificationListenerSettings();
  };

  const handleToggleFilter = (val: boolean) => {
    setFilterEnabled(val);
    blockerEngine.setNotificationFilterEnabled(val);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showToast({
      title: val ? 'Notification Shield Active' : 'Notification Shield Paused',
      message: val
        ? 'Notifications will be intercepted and held silently in this vault.'
        : 'Notifications will pass through to system shade.',
      type: val ? 'success' : 'info',
      icon: val ? 'shield-check' : 'shield-off',
    });
  };

  const handleToggleSuppressAllNonVip = (val: boolean) => {
    setSuppressAllNonVip(val);
    blockerEngine.setSuppressAllNonVip(val);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showToast({
      title: val ? 'Regain Mode Enabled' : 'Blocked Apps Only Mode',
      message: val
        ? 'All non-VIP notifications will be held silently in your vault.'
        : 'Only notifications from apps in your Armory blocklist will be held.',
      type: val ? 'success' : 'info',
      icon: val ? 'filter-variant-plus' : 'filter-variant',
    });
  };

  const handleQuickWhitelist = (pkg: string, appName: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const updated = [...vipPackages.filter((p) => p !== pkg), pkg];
    setVipPackages(updated);
    blockerEngine.setVipPackages(updated);
    showToast({
      title: `${appName} Whitelisted`,
      message: 'Future notifications from this app will bypass the shield with sound & banners.',
      type: 'success',
      icon: 'shield-star',
    });
  };

  const handleClearAll = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    blockerEngine.clearAllSuppressedNotifications();
    setNotifications([]);
    setExpandedPackages(new Set());
    showToast({
      title: 'Vault Cleared',
      message: 'All held notifications have been permanently cleared.',
      type: 'info',
      icon: 'delete-sweep',
    });
  };

  const handleDismiss = async (id: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    blockerEngine.clearSuppressedNotification(id);
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDismissAllFromApp = async (pkg: string, appName: string) => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const targetItems = notifications.filter((n) => n.packageName === pkg);
    for (const item of targetItems) {
      blockerEngine.clearSuppressedNotification(item.id);
    }
    setNotifications((prev) => prev.filter((item) => item.packageName !== pkg));
    setExpandedPackages((prev) => {
      const next = new Set(prev);
      next.delete(pkg);
      return next;
    });
    showToast({
      title: `Cleared ${appName}`,
      message: `${targetItems.length} notifications permanently cleared.`,
      type: 'info',
      icon: 'delete-sweep',
    });
  };

  const handleLaunchApp = (pkg: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    launchApplication(pkg);
  };

  const openVipManager = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowVipModal(true);
    if (installedApps.length === 0) {
      const apps = await blockerEngine.getInstalledApps(false);
      setInstalledApps(apps);
    }
  };

  const handleToggleVip = (pkg: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let updated: string[];
    if (vipPackages.includes(pkg)) {
      updated = vipPackages.filter((p) => p !== pkg);
    } else {
      updated = [...vipPackages, pkg];
    }
    setVipPackages(updated);
    blockerEngine.setVipPackages(updated);
  };

  const handleCopyOtp = async (otp: string) => {
    await Clipboard.setStringAsync(otp);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: `Copied OTP ${otp}`,
      message: 'Ready to paste.',
      type: 'success',
      icon: 'content-copy',
    });
  };

  const handleAddToFinance = async (n: SuppressedNotification) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const outcome = await financeIngestionEngine.ingestNotificationEntry({
      packageName: n.packageName,
      title: n.title,
      text: n.body,
      timestampMs: n.postTime,
    });
    if (outcome === 'auto_posted') {
      showToast({
        title: 'Added to NeuroFinance',
        message: 'Transaction auto-posted to your ledger.',
        type: 'success',
        icon: 'cash-check',
      });
    } else if (outcome === 'pending_review') {
      showToast({
        title: 'Queued in Auto-Capture Inbox',
        message: 'Open NeuroFinance to confirm category.',
        type: 'success',
        icon: 'inbox-arrow-down',
      });
    } else if (outcome === 'duplicate' || outcome === 'merged') {
      showToast({
        title: 'Already Synced',
        message: 'This payment was already captured in NeuroFinance.',
        type: 'info',
        icon: 'check-all',
      });
    } else {
      showToast({
        title: 'No Amount Detected',
        message: 'Could not extract an explicit currency amount from this alert.',
        type: 'warning',
        icon: 'alert-circle-outline',
      });
    }
  };

  const toggleGroupExpand = (pkg: string) => {
    setExpandedPackages((prev) => {
      const next = new Set(prev);
      if (next.has(pkg)) {
        next.delete(pkg);
      } else {
        next.add(pkg);
      }
      return next;
    });
  };

  // Distinct apps in notifications for tab filter
  const distinctApps = useMemo(() => {
    const map = new Map<string, string>();
    notifications.forEach((n) => {
      if (n.packageName && n.appName) {
        map.set(n.packageName, n.appName);
      }
    });
    return Array.from(map.entries()).map(([pkg, name]) => ({ pkg, name }));
  }, [notifications]);

  // Today's AI & Smart Analysis
  const todayAnalysis = useMemo(() => {
    return buildTodayNotificationAnalysis(notifications, selectedAppFilter);
  }, [notifications, selectedAppFilter]);

  // Filtered notifications
  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (selectedAppFilter !== 'ALL' && n.packageName !== selectedAppFilter) {
        return false;
      }
      if (selectedCategoryFilter !== 'all' && classifyVaultNotification(n) !== selectedCategoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = n.title?.toLowerCase().includes(q);
        const matchesBody = n.body?.toLowerCase().includes(q);
        const matchesApp = n.appName?.toLowerCase().includes(q);
        return matchesTitle || matchesBody || matchesApp;
      }
      return true;
    });
  }, [notifications, selectedAppFilter, selectedCategoryFilter, searchQuery]);

  // Grouped by App list
  const groupedList = useMemo(() => {
    return groupNotificationsByApp(filteredNotifications);
  }, [filteredNotifications]);

  // Paginated Results (10 by 10)
  const paginatedGroups = useMemo(() => {
    return paginateList<AppNotificationGroup>(groupedList, page, 10);
  }, [groupedList, page]);

  const paginatedStream = useMemo(() => {
    return paginateList<SuppressedNotification>(filteredNotifications, page, 10);
  }, [filteredNotifications, page]);

  const handleLoadMore = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPage((prev) => prev + 1);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header with smart universal back handling */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleSmartBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0, marginLeft: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <CozyIcon name="notification" size={28} bare />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.badge} numberOfLines={1}>QUIET FIREWALL</Text>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>
              Notification Vault
            </Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.vipBtn, { flexShrink: 0 }]} onPress={openVipManager}>
          <MaterialCommunityIcons name="shield-star" size={16} color="#00E699" />
          <Text style={styles.vipBtnText}>VIP Apps</Text>
        </TouchableOpacity>
        {notifications.length > 0 && (
          <TouchableOpacity style={[styles.clearBtn, { flexShrink: 0 }]} onPress={handleClearAll}>
            <Text style={styles.clearBtnText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor="#00E699" />
        }
      >
        {/* Real-Time Permission & Service Status Card */}
        {!postNotifGranted && (
          <TouchableOpacity
            style={styles.permBanner}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              void PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
              ).then((res) => {
                if (res !== PermissionsAndroid.RESULTS.GRANTED) {
                  blockerEngine.openAppNotificationSettings('com.neuroninja.app');
                }
                return fetchVaultData();
              });
            }}
          >
            <View style={styles.permIconBox}>
              <MaterialCommunityIcons name="bell-plus-outline" size={24} color="#F59E0B" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.permTitle}>Allow Status Bar Digest — Tap to Allow</Text>
              <Text style={styles.permSub}>
                Grant Notification permission so NeuroNinja can show held alerts in your notification shade.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#F59E0B" />
          </TouchableOpacity>
        )}

        {!isListenerGranted ? (
          <TouchableOpacity style={styles.permBanner} onPress={handleOpenListenerSettings}>
            <View style={styles.permIconBox}>
              <MaterialCommunityIcons name="bell-alert" size={24} color="#F59E0B" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.permTitle}>Notification Access Off — Tap to Turn On</Text>
              <Text style={styles.permSub}>
                Enable &quot;NeuroNinja Notif Filter&quot; in Android Notification Access to intercept and hold alerts.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#F59E0B" />
          </TouchableOpacity>
        ) : !isListenerConnected ? (
          <TouchableOpacity
            style={[styles.permBanner, { borderColor: 'rgba(56,189,248,0.35)', backgroundColor: 'rgba(56,189,248,0.1)' }]}
            onPress={() => {
              blockerEngine.rebindNotificationListener();
              void handleRefresh();
            }}
          >
            <View style={[styles.permIconBox, { backgroundColor: 'rgba(56,189,248,0.18)' }]}>
              <MaterialCommunityIcons name="sync" size={22} color="#38BDF8" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.permTitle, { color: '#38BDF8' }]}>Permission Granted • Connecting…</Text>
              <Text style={styles.permSub}>
                Tap to bind NeuroNinja Notif Filter service now.
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View
            style={[
              styles.liveStatusPill,
              !filterEnabled && { borderColor: 'rgba(148,163,184,0.3)', backgroundColor: 'rgba(148,163,184,0.08)' },
            ]}
          >
            <View
              style={[
                styles.liveDot,
                { backgroundColor: filterEnabled ? '#00E699' : '#94A3B8' },
              ]}
            />
            <Text style={[styles.liveStatusText, !filterEnabled && { color: '#94A3B8' }]}>
              {filterEnabled
                ? `Working • Intercepting Notifications Live (${notifications.length} held)`
                : 'Paused • Firewall Toggle Off'}
            </Text>
          </View>
        )}

        {/* Master Control Card */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={[styles.cardHeading, { marginBottom: 0 }]}>SHIELD ENGINE CONFIGURATION</Text>
            <TouchableOpacity
              onPress={() => router.push('/lifeos/ai/notifications' as any)}
              style={{
                backgroundColor: 'rgba(16,185,129,0.14)',
                borderWidth: 1,
                borderColor: '#10B981',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
            >
              <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '800' }}>AI Triage Rules →</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <MaterialCommunityIcons name="bell-cancel" size={22} color="#00E699" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Notification Firewall Active</Text>
              <Text style={styles.rowSub}>
                Mutes chimes, removes banners, and holds alerts silently in this vault
              </Text>
            </View>
            <Switch
              value={filterEnabled}
              onValueChange={handleToggleFilter}
              thumbColor={filterEnabled ? '#00E699' : '#64748B'}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          <View style={styles.row}>
            <MaterialCommunityIcons name="filter-variant-plus" size={22} color="#818CF8" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Regain Mode (Hold All Except VIP)</Text>
              <Text style={styles.rowSub}>
                Silences all apps. Only critical calls, alarms, and your VIP apps reach you
              </Text>
            </View>
            <Switch
              value={suppressAllNonVip}
              onValueChange={handleToggleSuppressAllNonVip}
              thumbColor={suppressAllNonVip ? '#818CF8' : '#64748B'}
              trackColor={{ false: '#334155', true: '#1E1B4B' }}
            />
          </View>

          <View style={styles.row}>
            <MaterialCommunityIcons name="shield-sun" size={22} color="#06B6D4" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Dopamine Text Obfuscation</Text>
              <Text style={styles.rowSub}>
                Strips clickbait hooks and sensational previews into calm badges
              </Text>
            </View>
            <Switch
              value={dopamineObfuscation}
              onValueChange={setDopamineObfuscation}
              thumbColor={dopamineObfuscation ? '#06B6D4' : '#64748B'}
              trackColor={{ false: '#334155', true: '#083344' }}
            />
          </View>
        </View>

        {/* Status Digest Card */}
        <View style={styles.digestCard}>
          <View style={styles.digestHeader}>
            <MaterialCommunityIcons name="shield-lock-outline" size={26} color="#00E699" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.digestBadge}>STATUS BAR CONSOLIDATION</Text>
              <Text style={styles.digestTitle}>
                {notifications.length === 0
                  ? 'All Calm • Shield Active'
                  : `${notifications.length} Alerts Held Across ${distinctApps.length} Apps`}
              </Text>
            </View>
          </View>
          <Text style={styles.digestBody}>
            {notifications.length === 0
              ? 'Zero notification chimes or buzzes have interrupted you today. Blocked apps are silenced in the background.'
              : 'Notifications are summarized into a single quiet NeuroNinja notification in your status bar instead of 20+ dopamine pings. Normal Messages/SMS & OTPs stay protected by default.'}
          </Text>
        </View>

        {/* Today Intelligence & Gmail / Finance Digest */}
        <View style={styles.analysisCard}>
          <TouchableOpacity
            style={styles.analysisHeader}
            onPress={() => setAnalysisExpanded((v) => !v)}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Ionicons name="analytics-outline" size={18} color="#38BDF8" />
              <Text style={styles.analysisTitle}>Analyze Today ({todayAnalysis.totalToday})</Text>
            </View>
            <Ionicons
              name={analysisExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color="#94A3B8"
            />
          </TouchableOpacity>
          {analysisExpanded && (
            <View style={styles.analysisBody}>
              <Text style={styles.analysisHeadline}>{todayAnalysis.digestHeadline}</Text>

              {todayAnalysis.importantGmailAlerts.length > 0 && (
                <View style={styles.analysisSection}>
                  <Text style={styles.analysisSubLabel}>📧 IMPORTANT GMAIL & WORK ALERTS</Text>
                  {todayAnalysis.importantGmailAlerts.map((item) => (
                    <Text key={item.id} style={styles.analysisBullet} numberOfLines={2}>
                      • <Text style={{ fontWeight: '800', color: '#F8FAFC' }}>{item.title}</Text>
                      {item.body ? ` — ${item.body}` : ''}
                    </Text>
                  ))}
                </View>
              )}

              {todayAnalysis.detectedPayments.length > 0 && (
                <View style={styles.analysisSection}>
                  <Text style={[styles.analysisSubLabel, { color: '#10B981' }]}>
                    💰 PAYMENTS & BANK ALERTS ({todayAnalysis.financeCount})
                  </Text>
                  {todayAnalysis.detectedPayments.slice(0, 3).map((item) => (
                    <View key={item.id} style={styles.paymentMiniRow}>
                      <Text style={[styles.analysisBullet, { flex: 1 }]} numberOfLines={1}>
                        • {item.title} {item.body ? `— ${item.body}` : ''}
                      </Text>
                      <TouchableOpacity
                        style={styles.miniFinanceBtn}
                        onPress={() => void handleAddToFinance(item)}
                      >
                        <Text style={styles.miniFinanceBtnText}>+ Finance</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {todayAnalysis.perAppSummary.length > 0 && (
                <View style={styles.analysisSection}>
                  <Text style={[styles.analysisSubLabel, { color: '#818CF8' }]}>
                    📱 TOP APPS TODAY
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {todayAnalysis.perAppSummary.map((app) => (
                      <TouchableOpacity
                        key={app.packageName}
                        style={styles.appSummaryChip}
                        onPress={() => {
                          setSelectedAppFilter(app.packageName);
                          setPage(1);
                        }}
                      >
                        <Text style={styles.appSummaryChipText}>
                          {app.appName}: {app.count}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>

        {/* View Mode Switcher: Grouped vs Stream */}
        <View style={styles.viewModeSwitcher}>
          <TouchableOpacity
            style={[styles.modeTab, viewMode === 'grouped' && styles.modeTabActive]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setViewMode('grouped');
            }}
          >
            <MaterialCommunityIcons
              name="folder-outline"
              size={16}
              color={viewMode === 'grouped' ? '#00E699' : '#94A3B8'}
            />
            <Text style={[styles.modeTabText, viewMode === 'grouped' && styles.modeTabTextActive]}>
              Grouped by App ({groupedList.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, viewMode === 'stream' && styles.modeTabActive]}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setViewMode('stream');
            }}
          >
            <MaterialCommunityIcons
              name="timeline-clock-outline"
              size={16}
              color={viewMode === 'stream' ? '#00E699' : '#94A3B8'}
            />
            <Text style={[styles.modeTabText, viewMode === 'stream' && styles.modeTabTextActive]}>
              Timeline ({filteredNotifications.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filter Pills */}
        {distinctApps.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.pillScroll}
            contentContainerStyle={styles.pillContainer}
          >
            <TouchableOpacity
              style={[styles.pill, selectedAppFilter === 'ALL' && styles.pillActive]}
              onPress={() => {
                setSelectedAppFilter('ALL');
                setPage(1);
              }}
            >
              <Text
                style={[styles.pillText, selectedAppFilter === 'ALL' && styles.pillTextActive]}
              >
                All ({notifications.length})
              </Text>
            </TouchableOpacity>

            {distinctApps.map(({ pkg, name }) => {
              const count = notifications.filter((n) => n.packageName === pkg).length;
              const isActive = selectedAppFilter === pkg;
              return (
                <TouchableOpacity
                  key={pkg}
                  style={[styles.pill, isActive && styles.pillActive]}
                  onPress={() => {
                    setSelectedAppFilter(pkg);
                    setPage(1);
                  }}
                >
                  <Text style={[styles.pillText, isActive && styles.pillTextActive]}>
                    {name} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Smart Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.pillScroll}
          contentContainerStyle={styles.pillContainer}
        >
          {(
            [
              { id: 'all', label: 'All Categories' },
              { id: 'finance', label: '💰 Finance' },
              { id: 'gmail_work', label: '📧 Gmail & Work' },
              { id: 'otp_urgent', label: '🔐 OTP & Urgent' },
              { id: 'messages', label: '💬 Messages' },
              { id: 'social_promo', label: '📢 Social & Promo' },
            ] as { id: 'all' | VaultNotificationCategory; label: string }[]
          ).map((cat) => {
            const active = selectedCategoryFilter === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.pill, active && styles.pillActive]}
                onPress={() => {
                  setSelectedCategoryFilter(cat.id);
                  setPage(1);
                }}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{cat.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Search Bar (Always Available) */}
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search app, sender, Gmail alert, payment, or OTP..."
            placeholderTextColor="#64748B"
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              setPage(1);
            }}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        {/* Notifications Section */}
        <View style={styles.inboxSection}>
          <View style={styles.inboxHeader}>
            <Text style={styles.inboxTitle}>
              {viewMode === 'grouped'
                ? `Held App Bundles (${groupedList.length})`
                : `Held Notifications (${filteredNotifications.length})`}
            </Text>
            <Text style={styles.inboxSub}>
              {isInitialLoading ? 'Syncing...' : 'Intercepted & Protected'}
            </Text>
          </View>

          {/* Instant Skeleton State during fetch */}
          {isInitialLoading ? (
            <View style={styles.skeletonContainer}>
              <View style={styles.skeletonCard}>
                <ActivityIndicator size="small" color="#00E699" />
                <Text style={styles.skeletonText}>Loading Suppressed Notification Vault...</Text>
              </View>
              <View style={[styles.skeletonCard, { opacity: 0.6 }]} />
              <View style={[styles.skeletonCard, { opacity: 0.3 }]} />
            </View>
          ) : filteredNotifications.length === 0 ? (
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="bell-check-outline" size={36} color="#00E699" />
              <Text style={styles.emptyTitle}>Zero Distraction Noise</Text>
              <Text style={styles.emptySub}>
                {notifications.length === 0
                  ? 'No notifications currently held. When blocked apps fire alerts, they will appear here silently.'
                  : 'No notifications match your current filter.'}
              </Text>
            </View>
          ) : viewMode === 'grouped' ? (
            /* Grouped App Accordion Cards */
            <>
              {paginatedGroups.data.map((group) => (
                <AppNotificationGroupCard
                  key={group.packageName}
                  group={group}
                  isExpanded={expandedPackages.has(group.packageName)}
                  onToggleExpand={() => toggleGroupExpand(group.packageName)}
                  onDismissNotification={handleDismiss}
                  onDismissAllFromApp={handleDismissAllFromApp}
                  onLaunchApp={handleLaunchApp}
                  onWhitelistVip={handleQuickWhitelist}
                  onAddToFinance={(n) => void handleAddToFinance(n)}
                  onCopyOtp={(otp) => void handleCopyOtp(otp)}
                  isVip={vipPackages.includes(group.packageName)}
                  dopamineObfuscation={dopamineObfuscation}
                />
              ))}

              {/* Pagination (10 next 10) for Grouped View */}
              {paginatedGroups.hasMore && (
                <TouchableOpacity style={styles.loadMoreBtn} onPress={handleLoadMore}>
                  <MaterialCommunityIcons name="chevron-double-down" size={18} color="#00E699" />
                  <Text style={styles.loadMoreText}>
                    Load Next 10 App Groups ({paginatedGroups.remaining} remaining)
                  </Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            /* Chronological Flat Stream (Paginated 10-by-10) */
            <>
              {paginatedStream.data.map((n) => {
                const clean = dopamineObfuscation
                  ? sanitizeDopamineAlert(n.title, n.body, n.appName)
                  : { cleanTitle: n.title, cleanBody: n.body };

                return (
                  <View key={n.id} style={styles.notifCard}>
                    <View style={styles.notifIconWrapper}>
                      <AppIcon packageName={n.packageName} appName={n.appName} size={36} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={styles.notifTop}>
                        <Text style={styles.notifApp}>{n.appName}</Text>
                        <Text style={styles.notifTime}>{n.formattedTime}</Text>
                      </View>
                      <Text style={styles.notifTitle}>{clean.cleanTitle}</Text>
                      {clean.cleanBody ? (
                        <Text style={styles.notifBody} numberOfLines={3}>
                          {clean.cleanBody}
                        </Text>
                      ) : null}

                      {/* Quick Action Row */}
                      <View style={styles.notifActions}>
                        {isFinancialNotification(n) && (
                          <TouchableOpacity
                            style={styles.openAppBtn}
                            onPress={() => void handleAddToFinance(n)}
                          >
                            <MaterialCommunityIcons name="cash-plus" size={14} color="#10B981" />
                            <Text style={styles.openAppText}>+ Finance</Text>
                          </TouchableOpacity>
                        )}
                        {(() => {
                          const otp = extractOtpCode(`${n.title || ''} ${n.body || ''}`);
                          if (!otp) return null;
                          return (
                            <TouchableOpacity
                              style={styles.whitelistBtn}
                              onPress={() => void handleCopyOtp(otp)}
                            >
                              <MaterialCommunityIcons name="content-copy" size={14} color="#38BDF8" />
                              <Text style={[styles.whitelistText, { color: '#38BDF8' }]}>
                                OTP {otp}
                              </Text>
                            </TouchableOpacity>
                          );
                        })()}
                        <TouchableOpacity
                          style={styles.openAppBtn}
                          onPress={() => handleLaunchApp(n.packageName)}
                        >
                          <MaterialCommunityIcons name="launch" size={14} color="#00E699" />
                          <Text style={styles.openAppText}>Open App</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.whitelistBtn}
                          onPress={() => handleQuickWhitelist(n.packageName, n.appName)}
                        >
                          <MaterialCommunityIcons
                            name="shield-star-outline"
                            size={14}
                            color="#818CF8"
                          />
                          <Text style={styles.whitelistText}>Allow Alerts (VIP)</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.dismissPillBtn}
                          onPress={() => void handleDismiss(n.id)}
                        >
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={14}
                            color="#EF4444"
                          />
                          <Text style={styles.dismissPillText}>Dismiss</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.dismissBtn}
                      onPress={() => void handleDismiss(n.id)}
                    >
                      <Ionicons name="close" size={16} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                );
              })}

              {/* Pagination for Stream View */}
              {paginatedStream.hasMore && (
                <TouchableOpacity style={styles.loadMoreBtn} onPress={handleLoadMore}>
                  <MaterialCommunityIcons name="chevron-double-down" size={18} color="#00E699" />
                  <Text style={styles.loadMoreText}>
                    Load Next 10 Alerts ({paginatedStream.remaining} remaining)
                  </Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* VIP Whitelist Management Modal */}
      <Modal
        visible={showVipModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowVipModal(false)}
      >
        <SafeAreaView style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalBadge}>BYPASS RULES</Text>
                <Text style={styles.modalTitle}>VIP App Whitelist</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowVipModal(false)}
              >
                <Ionicons name="close" size={22} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDesc}>
              VIP apps bypass notification suppression completely. Their alerts, rings, and vibrations will never be held.
            </Text>

            <View style={styles.modalSearchBox}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search installed apps..."
                placeholderTextColor="#64748B"
                value={vipSearchQuery}
                onChangeText={setVipSearchQuery}
              />
            </View>

            <ScrollView style={styles.vipList}>
              {installedApps
                .filter(
                  (a) =>
                    !vipSearchQuery.trim() ||
                    (a.name || a.packageName).toLowerCase().includes(vipSearchQuery.toLowerCase()) ||
                    a.packageName.toLowerCase().includes(vipSearchQuery.toLowerCase())
                )
                .map((app) => {
                  const isVip = vipPackages.includes(app.packageName);
                  return (
                    <View key={app.packageName} style={styles.vipRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.vipAppName}>{app.name || app.packageName}</Text>
                        <Text style={styles.vipAppPkg}>{app.packageName}</Text>
                      </View>
                      <Switch
                        value={isVip}
                        onValueChange={() => handleToggleVip(app.packageName)}
                        thumbColor={isVip ? '#00E699' : '#64748B'}
                        trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                      />
                    </View>
                  );
                })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
      {/* Real-Time Notification Access Modal */}
      <Modal
        visible={showPermModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPermPromptDismissed(true);
          setShowPermModal(false);
        }}
      >
        <View style={styles.permModalOverlay}>
          <View style={styles.permModalBox}>
            <MaterialCommunityIcons name="bell-ring-outline" size={34} color="#F59E0B" />
            <Text style={styles.permModalTitle}>Turn On Notif Filter</Text>
            <Text style={styles.permModalBody}>
              NeuroNinja Notif Filter needs Android Notification Access to silence distracting alerts and hold them in your vault.
              {'\n\n'}In the next screen, toggle ON{' '}
              <Text style={{ fontWeight: '800', color: '#00E699' }}>NeuroNinja Notif Filter</Text>.
            </Text>
            <TouchableOpacity
              style={styles.permModalBtn}
              onPress={() => {
                setShowPermModal(false);
                handleOpenListenerSettings();
              }}
            >
              <Text style={styles.permModalBtnText}>Open Notification Access</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ paddingVertical: 8 }}
              onPress={() => {
                setPermPromptDismissed(true);
                setShowPermModal(false);
              }}
            >
              <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '700' }}>Not Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    backgroundColor: theme.bg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  badge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.textPrimary,
    marginTop: 1,
  },
  vipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    marginRight: 8,
  },
  vipBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.primary,
  },
  clearBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.danger,
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  permBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  liveStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveStatusText: {
    color: theme.primary,
    fontSize: 12.5,
    fontWeight: '800',
    flex: 1,
  },
  permModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    padding: 22,
  },
  permModalBox: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    gap: 10,
  },
  permModalTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  permModalBody: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  permModalBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    width: '100%',
    alignItems: 'center',
    marginTop: 6,
  },
  permModalBtnText: {
    color: theme.bg,
    fontSize: 14,
    fontWeight: '900',
  },
  permIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.warning,
  },
  permSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 16,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textMuted,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  rowSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 1,
    lineHeight: 15,
  },
  digestCard: {
    backgroundColor: 'rgba(0, 230, 153, 0.05)',
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.2)',
    marginBottom: 16,
  },
  digestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  digestBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1,
  },
  digestTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 1,
  },
  digestBody: {
    fontSize: 11,
    color: theme.textSecondary,
    lineHeight: 16,
  },
  viewModeSwitcher: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modeTabActive: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  modeTabTextActive: {
    color: theme.primary,
  },
  pillScroll: {
    marginBottom: 12,
  },
  pillContainer: {
    gap: 8,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  pillActive: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primary,
  },
  pillText: {
    fontSize: 12,
    color: theme.textSecondary,
    fontWeight: '600',
  },
  pillTextActive: {
    color: theme.primary,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    color: theme.textPrimary,
    fontSize: 13,
  },
  inboxSection: {
    marginTop: 4,
  },
  inboxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  inboxTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  inboxSub: {
    fontSize: 11,
    color: theme.textMuted,
  },
  skeletonContainer: {
    gap: 10,
  },
  skeletonCard: {
    height: 70,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  skeletonText: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  emptyCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.primary,
  },
  notifCard: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'flex-start',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  notifIconWrapper: {
    marginTop: 2,
  },
  notifTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notifApp: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  notifTime: {
    fontSize: 10,
    color: theme.textMuted,
  },
  notifTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 3,
  },
  notifBody: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  notifActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
    gap: 8,
  },
  openAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.2)',
  },
  openAppText: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  whitelistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(129, 140, 248, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.25)',
  },
  whitelistText: {
    color: '#818CF8',
    fontSize: 10,
    fontWeight: '700',
  },
  dismissPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  dismissPillText: {
    color: theme.danger,
    fontSize: 10,
    fontWeight: '700',
  },
  dismissBtn: {
    padding: 6,
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  modalContent: {
    flex: 1,
    backgroundColor: theme.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    marginTop: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalBadge: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalDesc: {
    fontSize: 12,
    color: theme.textSecondary,
    lineHeight: 18,
    marginBottom: 16,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  modalSearchInput: {
    flex: 1,
    marginLeft: 8,
    color: theme.textPrimary,
    fontSize: 13,
  },
  vipList: {
    flex: 1,
  },
  vipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  vipAppName: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  vipAppPkg: {
    fontSize: 11,
    color: theme.textMuted,
    marginTop: 2,
  },
  analysisCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.28)',
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  analysisHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  analysisTitle: { fontSize: 14, fontWeight: '900', color: theme.textPrimary },
  analysisBody: { padding: 14, gap: 10 },
  analysisHeadline: { fontSize: 12.5, color: theme.textSecondary, lineHeight: 18 },
  analysisSection: { gap: 5, paddingTop: 4, borderTopWidth: 1, borderTopColor: theme.cardBorder },
  analysisSubLabel: { fontSize: 10, fontWeight: '800', color: theme.info, letterSpacing: 1 },
  analysisBullet: { fontSize: 11.5, color: theme.textSecondary, lineHeight: 17 },
  paymentMiniRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniFinanceBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  miniFinanceBtnText: { fontSize: 10.5, fontWeight: '800', color: theme.primary },
  appSummaryChip: {
    backgroundColor: theme.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  appSummaryChipText: { fontSize: 11, fontWeight: '700', color: theme.textPrimary },
});
