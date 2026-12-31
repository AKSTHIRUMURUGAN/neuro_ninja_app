import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Network from 'expo-network';
import { OfflineBanner } from '@/components/common/OfflineBanner';
import { OfflineActionModal } from '@/components/common/OfflineActionModal';
import { registerOfflinePromptHandler } from '@/services/network/network-guard';

interface NetworkContextValue {
  isOnline: boolean;
  checkOnline: () => Promise<boolean>;
  requireOnline: (featureLabel: string, onRetry?: () => void) => Promise<boolean>;
  showOfflinePrompt: (featureLabel: string, onRetry?: () => void) => void;
  openNetworkSettings: () => void;
}

const NetworkContext = createContext<NetworkContextValue>({
  isOnline: true,
  checkOnline: async () => true,
  requireOnline: async () => true,
  showOfflinePrompt: () => {},
  openNetworkSettings: () => {},
});

function stateToOnline(state: Network.NetworkState | null | undefined): boolean {
  if (!state) return true;
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [featureLabel, setFeatureLabel] = useState('');
  const [checking, setChecking] = useState(false);
  const retryRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    let active = true;
    Network.getNetworkStateAsync()
      .then((s) => {
        if (active) setIsOnline(stateToOnline(s));
      })
      .catch(() => {});

    const sub = Network.addNetworkStateListener((s) => {
      if (active) setIsOnline(stateToOnline(s));
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const checkOnline = useCallback(async (): Promise<boolean> => {
    try {
      const s = await Network.getNetworkStateAsync();
      const online = stateToOnline(s);
      setIsOnline(online);
      return online;
    } catch {
      return true;
    }
  }, []);

  const openNetworkSettings = useCallback(() => {
    if (Platform.OS === 'android') {
      Linking.sendIntent('android.settings.WIRELESS_SETTINGS').catch(() => {
        void Linking.openSettings();
      });
    } else {
      void Linking.openSettings();
    }
  }, []);

  const showOfflinePrompt = useCallback((label: string, onRetry?: () => void) => {
    setFeatureLabel(label);
    retryRef.current = onRetry;
    setModalOpen(true);
  }, []);

  useEffect(() => {
    registerOfflinePromptHandler(showOfflinePrompt);
    return () => registerOfflinePromptHandler(null);
  }, [showOfflinePrompt]);

  const requireOnline = useCallback(
    async (label: string, onRetry?: () => void): Promise<boolean> => {
      const online = await checkOnline();
      if (online) return true;
      showOfflinePrompt(label, onRetry);
      return false;
    },
    [checkOnline, showOfflinePrompt]
  );

  const handleRetry = useCallback(async () => {
    setChecking(true);
    const online = await checkOnline();
    setChecking(false);
    if (online) {
      setModalOpen(false);
      const fn = retryRef.current;
      retryRef.current = undefined;
      fn?.();
    }
  }, [checkOnline]);

  return (
    <NetworkContext.Provider
      value={{
        isOnline,
        checkOnline,
        requireOnline,
        showOfflinePrompt,
        openNetworkSettings,
      }}
    >
      {children}
      <OfflineBanner visible={!isOnline} onPress={openNetworkSettings} />
      <OfflineActionModal
        visible={modalOpen}
        featureLabel={featureLabel}
        checking={checking}
        onTurnOnInternet={openNetworkSettings}
        onRetry={() => void handleRetry()}
        onDismiss={() => {
          setModalOpen(false);
          retryRef.current = undefined;
        }}
      />
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  return useContext(NetworkContext);
}
