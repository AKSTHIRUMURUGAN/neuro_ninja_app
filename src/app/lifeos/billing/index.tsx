import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { requireNetworkBeforeAction } from '../../../services/network/network-guard';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import { guardianService } from '../../../services/guardian/guardian-service';
import type { SubscriptionInfo, SubscriptionTier } from '../../../services/guardian/guardian-types';
import { syncEngine } from '../../../services/sync/sync-engine';
import { openRazorpaySubscriptionCheckout } from '../../../services/wallet/razorpay-checkout';

interface BillingPlanDef {
  tier: SubscriptionTier;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  webPlanMonthly: string;
  webPlanYearly: string;
  desc: string;
  features: string[];
  badge?: string;
}

const PLANS: BillingPlanDef[] = [
  {
    tier: 'free',
    name: 'Free Ninja',
    priceMonthly: 0,
    priceYearly: 0,
    webPlanMonthly: 'free',
    webPlanYearly: 'free',
    desc: 'Essential habits, basic app blocker, and 3 brain games',
    features: ['Core habits (up to 3)', 'Basic app blocker', 'Top 3 brain games'],
  },
  {
    tier: 'pro',
    name: 'Pro Dojo',
    priceMonthly: 299,
    priceYearly: 2999,
    webPlanMonthly: 'premium_monthly',
    webPlanYearly: 'premium_yearly',
    desc: 'Full power: all 28 games, floating HUD, and unlimited Chrome + Mobile sync',
    features: [
      'Unlimited Habits, Tasks & AI Coach',
      'All 28 Neuro Arena brain games & Chess bot',
      'Floating Doomscroll HUD overlay with custom caps',
      'Unlimited Neuro Store themes',
      'Real-time Chrome & Android cloud sync',
    ],
    badge: 'MOST POPULAR',
  },
  {
    tier: 'guardian',
    name: 'Guardian Family',
    priceMonthly: 599,
    priceYearly: 5999,
    webPlanMonthly: 'pro_monthly',
    webPlanYearly: 'pro_monthly',
    desc: 'Complete family shield, remote locks, and multi-device accountability',
    features: [
      'Everything in Pro Dojo',
      'Up to 5 linked Family members',
      'Remote App Blocker & override approvals',
      'Weekly screen time & habit audit report',
      'Priority accountability verification',
    ],
    badge: 'FAMILY SHIELD',
  },
];

export default function BillingScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState<number | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [checkingOutTier, setCheckingOutTier] = useState<SubscriptionTier | null>(null);

  const refreshState = useCallback(async () => {
    try {
      const status = await syncEngine.getStatus();
      setIsAuthenticated(Boolean(status.isAuthenticated && !status.authExpired));
      setUserEmail(status.user?.email || null);
      const sub = status.isAuthenticated
        ? await guardianService.syncSubscriptionFromCloud()
        : await guardianService.getSubscription();
      setSubscription(sub);
    } catch (e) {
      console.error('[BillingScreen] load error:', e);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshState();
    }, 0);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshState();
      }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [refreshState]);

  const handleApplyCoupon = async () => {
    const online = await requireNetworkBeforeAction('Applying Coupon', () => {
      void handleApplyCoupon();
    });
    if (!online) return;
    const code = couponCode.trim().toUpperCase();
    if (!code) return;

    try {
      const token = await syncEngine.getAuthToken();
      if (token) {
        const apiUrl = await syncEngine.getApiUrl();
        const planId = cycle === 'yearly' ? 'premium_yearly' : 'premium_monthly';
        const res = await fetch(`${apiUrl}/api/billing/validate-coupon`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code, planId }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.valid) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setCouponDiscount(data.discountPercent ?? 20);
          setCouponMsg(data.message || `Coupon ${code} applied!`);
          return;
        }
      }
    } catch {
      // Fallback to local validation below
    }

    const res = guardianService.applyCoupon(code);
    if (res.valid) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCouponDiscount(res.discountPercent ?? 50);
      setCouponMsg(res.message);
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setCouponDiscount(null);
      setCouponMsg(res.message);
    }
  };

  const handleSelectTier = async (plan: BillingPlanDef) => {
    const online = await requireNetworkBeforeAction('Subscription Checkout', () => {
      void handleSelectTier(plan);
    });
    if (!online) return;
    if (plan.tier === 'free' || plan.tier === subscription?.tier) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (!isAuthenticated) {
      showToast({
        title: 'Sign In to Sync Membership',
        message: 'Sign in once so your Razorpay plan syncs across Chrome & Android.',
        type: 'info',
      });
      router.push('/auth?next=/lifeos/billing' as any);
      return;
    }

    const webPlanId = cycle === 'yearly' ? plan.webPlanYearly : plan.webPlanMonthly;
    setCheckingOutTier(plan.tier);

    try {
      const result = await openRazorpaySubscriptionCheckout({
        planId: webPlanId,
        couponCode: couponDiscount ? couponCode.trim().toUpperCase() : undefined,
      });

      if (result.success) {
        const updated = await guardianService.syncSubscriptionFromCloud();
        setSubscription(updated);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({
          title: `${plan.name} Unlocked!`,
          message: 'Your membership is now live on both Chrome & Android.',
          mood: 'celebrate',
        });
      } else if (!result.cancelled && result.error) {
        showToast({
          title: 'Checkout Issue',
          message: result.error,
          mood: 'sad',
        });
      }
    } finally {
      setCheckingOutTier(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/lifeos' as any))}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Membership</Text>
        <TouchableOpacity
          style={styles.syncRefreshBtn}
          onPress={() => void refreshState()}
          accessibilityLabel="Refresh subscription status"
        >
          <Ionicons name="sync-outline" size={18} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Cozy Mascot Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <Image
              source={resolveMascotSource(subscription?.tier && subscription.tier !== 'free' ? 'celebrating' : 'kani', 80)}
              style={styles.heroMascot}
              contentFit="contain"
            />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.syncBadge}>
                <Ionicons name="checkmark-circle" size={13} color={theme.primary} />
                <Text style={styles.syncBadgeText}>Chrome + Mobile Sync</Text>
              </View>
              <Text style={styles.heroTitle}>
                {(subscription?.tier ?? 'free').toUpperCase()} TIER
              </Text>
              <Text style={styles.heroSub}>
                {isAuthenticated
                  ? `Linked to ${userEmail || 'your Dojo account'}`
                  : 'Sign in so your Razorpay upgrade syncs to Chrome & Phone'}
              </Text>
            </View>
          </View>

          {!isAuthenticated && (
            <TouchableOpacity
              style={styles.authBannerBtn}
              onPress={() => router.push('/auth?next=/lifeos/billing' as any)}
              activeOpacity={0.85}
            >
              <Ionicons name="person-circle-outline" size={18} color={theme.primaryText} />
              <Text style={styles.authBannerBtnText}>Sign In / Create Account First</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Billing Cycle Segmented Pill */}
        <View style={styles.cycleWrap}>
          {(['monthly', 'yearly'] as const).map((c) => {
            const active = cycle === c;
            return (
              <TouchableOpacity
                key={c}
                style={[styles.cycleBtn, active && styles.cycleBtnActive]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setCycle(c);
                }}
              >
                <Text style={[styles.cycleText, active && styles.cycleTextActive]}>
                  {c === 'monthly' ? 'Monthly' : 'Yearly · Save 17%'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Plan Cards */}
        {PLANS.map((plan) => {
          const isCurrent = subscription?.tier === plan.tier;
          const basePrice = cycle === 'monthly' ? plan.priceMonthly : plan.priceYearly;
          const finalPrice =
            couponDiscount && basePrice > 0
              ? Math.max(0, Math.round(basePrice * (1 - couponDiscount / 100)))
              : basePrice;
          const isBusy = checkingOutTier === plan.tier;

          return (
            <View
              key={plan.tier}
              style={[
                styles.planCard,
                plan.badge ? styles.planCardFeatured : null,
                isCurrent ? styles.planCardCurrent : null,
              ]}
            >
              {plan.badge && (
                <View style={styles.planBadge}>
                  <Text style={styles.planBadgeText}>{plan.badge}</Text>
                </View>
              )}

              <View style={styles.planTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>{plan.name}</Text>
                  <Text style={styles.planDesc}>{plan.desc}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.planPrice}>
                    {basePrice === 0 ? 'Free' : `₹${finalPrice}`}
                  </Text>
                  {basePrice > 0 && (
                    <Text style={styles.planInterval}>
                      /{cycle === 'monthly' ? 'mo' : 'yr'}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.featureList}>
                {plan.features.map((f) => (
                  <View key={f} style={styles.featureRow}>
                    <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
                    <Text style={styles.featureText}>{f}</Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.selectPlanBtn,
                  isCurrent && styles.selectPlanBtnCurrent,
                ]}
                disabled={isCurrent || plan.tier === 'free' || Boolean(checkingOutTier)}
                onPress={() => void handleSelectTier(plan)}
                activeOpacity={0.86}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color={theme.primaryText} />
                ) : (
                  <Text
                    style={[
                      styles.selectPlanText,
                      isCurrent && styles.selectPlanTextCurrent,
                    ]}
                  >
                    {isCurrent
                      ? 'Current Active Plan'
                      : plan.tier === 'free'
                      ? 'Included Free'
                      : `Pay ₹${finalPrice} via Razorpay`}
                  </Text>
                )}
              </TouchableOpacity>
              {plan.tier !== 'free' && !isCurrent ? (
                <Text style={styles.reassuranceText}>
                  Cancel anytime · Kage reminds you before any renewal
                </Text>
              ) : null}
            </View>
          );
        })}

        {/* Coupon Box */}
        <View style={styles.couponCard}>
          <Text style={styles.couponLabel}>Have a promo code?</Text>
          <View style={styles.couponRow}>
            <TextInput
              style={styles.couponInput}
              value={couponCode}
              onChangeText={setCouponCode}
              placeholder="Enter code (e.g. NINJA50)"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={styles.couponBtn} onPress={() => void handleApplyCoupon()}>
              <Text style={styles.couponBtnText}>Apply</Text>
            </TouchableOpacity>
          </View>
          {couponMsg ? (
            <Text
              style={[
                styles.couponMsg,
                { color: couponDiscount ? theme.primary : '#EF4444' },
              ]}
            >
              {couponMsg}
            </Text>
          ) : null}
        </View>

        {/* Kaval Security Footer */}
        <View style={styles.trustFooter}>
          <Image
            source={resolveMascotSource('kaval', 36)}
            style={{ width: 32, height: 32 }}
            contentFit="contain"
          />
          <Text style={styles.trustText}>
            Secured by Razorpay web checkout · Works on Chrome & Android · Cancel anytime
          </Text>
        </View>
      </ScrollView>

      <LifeOSMascotChatFab buddy="kage" domain="Membership & Billing" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    syncRefreshBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollContent: {
      paddingHorizontal: 16,
      paddingBottom: 92,
      gap: 14,
    },
    heroCard: {
      backgroundColor: theme.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 12,
    },
    heroRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    heroMascot: {
      width: 72,
      height: 72,
    },
    syncBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      alignSelf: 'flex-start',
      backgroundColor: hexToRgba(theme.primary, 0.12),
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
    syncBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.primary,
    },
    heroTitle: {
      fontSize: 20,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    heroSub: {
      fontSize: 12.5,
      color: theme.textSecondary,
      lineHeight: 17,
    },
    authBannerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.primary,
      borderRadius: 14,
      paddingVertical: 11,
    },
    authBannerBtnText: {
      fontSize: 13.5,
      fontWeight: '800',
      color: theme.primaryText,
    },
    cycleWrap: {
      flexDirection: 'row',
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 4,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    cycleBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 12,
      alignItems: 'center',
    },
    cycleBtnActive: {
      backgroundColor: theme.primary,
    },
    cycleText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    cycleTextActive: {
      color: theme.primaryText,
    },
    planCard: {
      backgroundColor: theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 12,
    },
    planCardFeatured: {
      borderColor: hexToRgba(theme.primary, 0.55),
      borderWidth: 1.5,
    },
    planCardCurrent: {
      backgroundColor: hexToRgba(theme.primary, 0.06),
    },
    planBadge: {
      alignSelf: 'flex-start',
      backgroundColor: hexToRgba(theme.primary, 0.14),
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
    },
    planBadgeText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: theme.primary,
      letterSpacing: 0.4,
    },
    planTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 10,
    },
    planName: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    planDesc: {
      fontSize: 12.5,
      color: theme.textSecondary,
      marginTop: 2,
      lineHeight: 17,
    },
    planPrice: {
      fontSize: 22,
      fontWeight: '900',
      color: theme.textPrimary,
    },
    planInterval: {
      fontSize: 11.5,
      color: theme.textMuted,
      fontWeight: '600',
    },
    featureList: {
      gap: 7,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    featureText: {
      fontSize: 13,
      color: theme.textPrimary,
      flex: 1,
    },
    selectPlanBtn: {
      backgroundColor: theme.primary,
      borderRadius: 16,
      minHeight: 56,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    reassuranceText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.textMuted,
      textAlign: 'center',
      marginTop: 4,
    },
    selectPlanBtnCurrent: {
      backgroundColor: hexToRgba(theme.primary, 0.14),
    },
    selectPlanText: {
      color: theme.primaryText,
      fontSize: 14,
      fontWeight: '800',
    },
    selectPlanTextCurrent: {
      color: theme.primary,
    },
    couponCard: {
      backgroundColor: theme.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 8,
    },
    couponLabel: {
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    couponRow: {
      flexDirection: 'row',
      gap: 8,
    },
    couponInput: {
      flex: 1,
      height: 42,
      borderRadius: 12,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    couponBtn: {
      paddingHorizontal: 16,
      borderRadius: 12,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    couponBtnText: {
      color: theme.primaryText,
      fontSize: 13,
      fontWeight: '800',
    },
    couponMsg: {
      fontSize: 12,
      fontWeight: '600',
    },
    trustFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 8,
      paddingVertical: 6,
    },
    trustText: {
      flex: 1,
      fontSize: 11.5,
      color: theme.textMuted,
      lineHeight: 16,
    },
  });
