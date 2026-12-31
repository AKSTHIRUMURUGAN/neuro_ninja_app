import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { syncEngine } from '../sync/sync-engine';
import { requireNetworkBeforeAction } from '../network/network-guard';

export interface DepositResult {
  success: boolean;
  amount?: number;
  paymentId?: string;
  orderId?: string;
  error?: string;
  cancelled?: boolean;
}

/**
 * Open Razorpay Standard Checkout in secure CustomTab/In-App Browser
 */
export async function openRazorpayDeposit(amountRupees: number): Promise<DepositResult> {
  try {
    const online = await requireNetworkBeforeAction('Payments & Checkout');
    if (!online) {
      return {
        success: false,
        error: 'No internet connection. Turn on Wi-Fi or mobile data to complete payment.',
      };
    }

    const baseUrl = await syncEngine.getApiUrl();
    const token = await syncEngine.getAuthToken();

    const redirectUri = Linking.createURL('wallet/callback');
    let checkoutUrl = `${baseUrl}/checkout?amount=${amountRupees}&redirect=${encodeURIComponent(redirectUri)}`;

    if (token) {
      const handshakeRes = await fetch(`${baseUrl}/api/wallet/checkout-session`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amountRupees, redirectUri }),
      }).catch(() => null);

      if (!handshakeRes || !handshakeRes.ok) {
        return {
          success: false,
          error: 'Could not initialize a secure checkout session. Please try again.',
        };
      }
      const data = await handshakeRes.json().catch(() => null);
      if (!data?.checkoutUrl || typeof data.checkoutUrl !== 'string' || !data.checkoutUrl.startsWith('https://')) {
        return {
          success: false,
          error: 'Invalid checkout session URL returned by server.',
        };
      }
      checkoutUrl = data.checkoutUrl;
    }

    // Open in secure browser session with automatic redirect handling
    const result = await WebBrowser.openAuthSessionAsync(checkoutUrl, redirectUri);

    if (result.type === 'success' && result.url) {
      const parsed = Linking.parse(result.url);
      const queryParams = parsed.queryParams || {};

      const status = queryParams.status;
      if (status === 'success') {
        const paymentId = (queryParams.paymentId as string) || '';
        const orderId = (queryParams.orderId as string) || '';
        return {
          success: true,
          amount: amountRupees,
          paymentId,
          orderId,
        };
      } else if (status === 'cancelled') {
        return {
          success: false,
          cancelled: true,
        };
      } else {
        const err = (queryParams.error as string) || 'Payment verification failed';
        return {
          success: false,
          error: err,
        };
      }
    }

    if (result.type === 'cancel' || result.type === 'dismiss') {
      return {
        success: false,
        cancelled: true,
      };
    }

    return {
      success: false,
      error: 'Checkout was closed before completion',
    };
  } catch (err: any) {
    console.error('[RazorpayCheckout] Error launching checkout:', err);
    return {
      success: false,
      error: err.message || 'Failed to initiate Razorpay checkout',
    };
  }
}

export interface SubscriptionCheckoutResult {
  success: boolean;
  planId?: string;
  paymentId?: string;
  orderId?: string;
  error?: string;
  cancelled?: boolean;
}

/**
 * Open Razorpay Subscription Checkout web form in Chrome Custom Tabs so Chrome & Mobile stay in sync.
 */
export async function openRazorpaySubscriptionCheckout(params: {
  planId: string;
  couponCode?: string;
}): Promise<SubscriptionCheckoutResult> {
  try {
    const baseUrl = await syncEngine.getApiUrl();
    const token = await syncEngine.getAuthToken();
    if (!token) {
      return {
        success: false,
        error: 'Please sign in first so your membership syncs across Chrome and your phone.',
      };
    }

    const redirectUri = Linking.createURL('billing/callback');
    const query = new URLSearchParams({
      mode: 'subscription',
      planId: params.planId,
      redirect: redirectUri,
      token,
    });
    if (params.couponCode?.trim()) {
      query.set('coupon', params.couponCode.trim().toUpperCase());
    }

    const checkoutUrl = `${baseUrl}/checkout?${query.toString()}`;
    const result = await WebBrowser.openAuthSessionAsync(checkoutUrl, redirectUri);

    if (result.type === 'success' && result.url) {
      const parsed = Linking.parse(result.url);
      const q = parsed.queryParams || {};
      if (q.status === 'success') {
        return {
          success: true,
          planId: (q.planId as string) || params.planId,
          paymentId: (q.paymentId as string) || '',
          orderId: (q.orderId as string) || '',
        };
      }
      if (q.status === 'cancelled') {
        return { success: false, cancelled: true };
      }
      return {
        success: false,
        error: (q.error as string) || 'Payment verification failed',
      };
    }

    if (result.type === 'cancel' || result.type === 'dismiss') {
      return { success: false, cancelled: true };
    }

    return { success: false, error: 'Checkout was closed before completion' };
  } catch (err: any) {
    console.error('[RazorpayCheckout] Subscription checkout error:', err);
    return {
      success: false,
      error: err?.message || 'Failed to launch Razorpay checkout form',
    };
  }
}
