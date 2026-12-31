import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CozyIcon } from '../../../components/ui/CozyIcon';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import {
  buildOmnipotentContextSnapshot,
  type OmnipotentContextSnapshot,
} from '../../../services/ai/neuro-ai-context';
import {
  approvePendingToolCall,
  DEFAULT_AI_PROVIDER_CONFIG,
  executeApprovedPlan,
  getAiProviderConfig,
  runNeuroAiCommand,
  saveAiProviderConfig,
  type AiProviderConfig,
  type AiProviderMode,
  type PendingApprovalItem,
} from '../../../services/ai/neuro-ai-router';
import { AiProvidersPanel } from '../../../components/ai/AiProvidersPanel';
import { AiPlaygroundPanel } from '../../../components/ai/AiPlaygroundPanel';
import { AiSetupJourney } from '../../../components/ai/AiSetupJourney';
import { AiKnowledgePanel } from '../../../components/ai/AiKnowledgePanel';
import {
  appendTurnToConversation,
  createNewConversation,
  deleteConversation,
  getOrCreateActiveConversation,
  listConversations,
  setActiveConversationId,
  type AiConversationThread,
} from '../../../services/ai/ai-conversation-store';
import type { MultiModulePlan } from '../../../services/ai/ai-planner';
import {
  generateProactiveBriefing,
  type ProactiveBriefingCard,
} from '../../../services/ai/proactive-briefings';
import {
  getMascotPersonaConfig,
  saveMascotPersonaConfig,
  type MascotPersonaConfig,
  type MascotSoundMode,
  type MascotTone,
} from '../../../services/ai/neuro-ai-persona';
import { NinjaMascotStage } from '../../../components/voice/NinjaMascotStage';
import {
  canDrawMascotOverlay,
  requestMascotOverlayPermission,
  scheduleMascotPopup,
  showMascotPopupNow,
} from '../../../services/ai/mascot-scheduler';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  provider?: string;
  actions?: string[];
  pendingApprovals?: PendingApprovalItem[];
  pendingPlan?: MultiModulePlan;
}

const QUICK_PROMPTS = [
  'Give me my full daily briefing',
  'Schedule mascot popup at 6:00 PM for Meeting Task',
  'Limit Instagram to 30 minutes',
  'Log ₹180 coffee and 500ml water',
];

export default function NeuroAiCommandCenterScreen() {
  const { theme } = useNinjaTheme();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialSetupStep: 'language' | 'brain' | 'ears' | 'voice' =
    params.tab === 'providers' || params.tab === 'brain'
      ? 'brain'
      : params.tab === 'offline' || params.tab === 'ears'
        ? 'ears'
        : params.tab === 'voice' || params.tab === 'personality'
          ? 'voice'
          : 'language';
  const [hubTab, setHubTab] = useState<'chat' | 'setup' | 'knowledge' | 'playground'>(
    params.tab === 'journey' ||
      params.tab === 'setup' ||
      params.tab === 'providers' ||
      params.tab === 'brain' ||
      params.tab === 'offline' ||
      params.tab === 'ears' ||
      params.tab === 'voice' ||
      params.tab === 'personality'
      ? 'setup'
      : params.tab === 'knowledge' || params.tab === 'playground'
        ? params.tab
        : 'chat'
  );
  const [showAdvancedBrain, setShowAdvancedBrain] = useState(
    params.tab === 'providers' || params.tab === 'brain'
  );
  const [snapshot, setSnapshot] = useState<OmnipotentContextSnapshot | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AiConversationThread[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'I am Neuro AI. I can read & update your Screen Time, Habits, Timeline, Reminders, Finance, and Health — and pop up your NeuroNinja Mascot at any time over any app.',
      provider: 'System',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  // Settings modal
  const [showSettings, setShowSettings] = useState(false);
  const [providerCfg, setProviderCfg] = useState<AiProviderConfig>(DEFAULT_AI_PROVIDER_CONFIG);
  const [personaCfg, setPersonaCfg] = useState<MascotPersonaConfig>({
    mascotName: 'NeuroNinja',
    tone: 'friendly_buddy',
    characterMode: 'friendly_companion',
    language: 'en',
    customGreeting: 'Ready to conquer your day, Ninja?',
    customPopupTemplate: 'Hey! Your {title} is starting now. Drop distractions and lock in!',
    voiceAlertEnabled: false,
  });
  const [overlayAllowed, setOverlayAllowed] = useState(false);
  const [briefing, setBriefing] = useState<ProactiveBriefingCard | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [snap, pCfg, mCfg, canDraw, brief, activeConv, allConvs] = await Promise.all([
        buildOmnipotentContextSnapshot(),
        getAiProviderConfig(),
        getMascotPersonaConfig(),
        canDrawMascotOverlay(),
        generateProactiveBriefing(),
        getOrCreateActiveConversation(),
        listConversations(),
      ]);
      if (!active) return;
      setSnapshot(snap);
      setProviderCfg(pCfg);
      setPersonaCfg(mCfg);
      setOverlayAllowed(canDraw);
      setBriefing(brief);
      setActiveConvId(activeConv.id);
      setConversations(allConvs);
      if (activeConv.messages.length > 0) {
        setMessages(
          activeConv.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            provider: m.provider,
            actions: m.actions,
          }))
        );
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || busy) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!promptOverride) setInput('');

    const conv = activeConvId ? { id: activeConvId } : await getOrCreateActiveConversation();
    if (!activeConvId) setActiveConvId(conv.id);

    const history = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    await appendTurnToConversation(conv.id, { role: 'user', text });

    try {
      const res = await runNeuroAiCommand(text, undefined, history);
      if (res.snapshot) setSnapshot(res.snapshot);
      const actions = res.executedActions.map((a) => a.displayTitle || a.spokenReply);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          provider: res.providerUsed,
          actions,
          pendingApprovals: res.pendingApprovals,
          pendingPlan: res.pendingPlan,
        },
      ]);
      await appendTurnToConversation(conv.id, {
        role: 'assistant',
        text: res.reply,
        provider: res.providerUsed,
        actions,
      });
      setConversations(await listConversations());
    } finally {
      setBusy(false);
    }
  };

  const handleApproveItem = async (msgId: string, item: PendingApprovalItem) => {
    const res = await approvePendingToolCall(item.intent);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingApprovals: (m.pendingApprovals || []).filter((p) => p.id !== item.id),
              actions: [...(m.actions || []), res.displayTitle || res.spokenReply],
            }
          : m
      )
    );
  };

  const handleDismissApproval = (msgId: string, itemId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingApprovals: (m.pendingApprovals || []).filter((p) => p.id !== itemId),
            }
          : m
      )
    );
  };

  const handleApprovePlan = async (msgId: string, plan: MultiModulePlan) => {
    const results = await executeApprovedPlan(plan);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingPlan: undefined,
              actions: [
                ...(m.actions || []),
                ...results.map((r) => r.displayTitle || r.spokenReply),
              ],
            }
          : m
      )
    );
  };

  const handleSaveSettings = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await Promise.all([saveAiProviderConfig(providerCfg), saveMascotPersonaConfig(personaCfg)]);
    setShowSettings(false);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <NinjaMascotStage mode={busy ? 'thinking' : 'idle'} size={42} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <CozyIcon name="ai" size={20} bare />
            <Text style={styles.headerTitle}>{personaCfg.mascotName}</Text>
          </View>
          <Text style={styles.headerSub}>Your Dojo Companion</Text>
        </View>
        <TouchableOpacity style={styles.iconBtn} onPress={() => void listConversations().then((list) => { setConversations(list); setShowHistoryModal(true); })}>
          <Ionicons name="time-outline" size={19} color={theme.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => {
            void createNewConversation('New Chat').then((fresh) => {
              setActiveConvId(fresh.id);
              setMessages([
                {
                  id: 'welcome',
                  role: 'assistant',
                  text: 'New conversation started. How can I help you today?',
                  provider: 'System',
                },
              ]);
              setHubTab('chat');
            });
          }}
        >
          <Ionicons name="add" size={20} color={theme.primary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.push('/lifeos/ai/settings' as any)}>
          <Ionicons name="settings-outline" size={20} color={theme.primary} />
        </TouchableOpacity>
      </View>

      {/* Simplified Cozy 4-Tab Pill Bar: Chat · Setup · Memory · Test */}
      <View style={styles.hubTabRow}>
        {(
          [
            { key: 'chat', label: 'Chat', icon: 'chatbubble-ellipses-outline' },
            { key: 'setup', label: 'Setup', icon: 'sparkles-outline' },
            { key: 'knowledge', label: 'Memory', icon: 'book-outline' },
            { key: 'playground', label: 'Test', icon: 'flask-outline' },
          ] as const
        ).map((t) => {
          const active = hubTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.hubTabBtn, active && styles.hubTabBtnActive]}
              onPress={() => {
                void Haptics.selectionAsync();
                setHubTab(t.key);
              }}
            >
              <Ionicons
                name={t.icon}
                size={14}
                color={active ? theme.primaryText : theme.textSecondary}
              />
              <Text style={[styles.hubTabText, active && styles.hubTabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {hubTab === 'setup' ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
          <AiSetupJourney
            config={providerCfg}
            initialStep={initialSetupStep}
            onChangeConfig={setProviderCfg}
            onFinish={() => setHubTab('chat')}
          />

          {/* Expandable Advanced Sections tucked neatly inside Setup (zero features lost) */}
          <View style={{ paddingHorizontal: 16, gap: 10, marginTop: 6 }}>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: theme.glassSurface ?? theme.card,
                borderWidth: 1,
                borderColor: theme.cardBorder,
                borderRadius: 18,
                paddingHorizontal: 16,
                paddingVertical: 13,
              }}
              onPress={() => setShowAdvancedBrain((v) => !v)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="cloud-outline" size={18} color={theme.primary} />
                <View>
                  <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' }}>
                    Advanced Brain Providers
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                    API keys, OpenRouter, custom endpoints
                  </Text>
                </View>
              </View>
              <Ionicons
                name={showAdvancedBrain ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
            {showAdvancedBrain && (
              <AiProvidersPanel config={providerCfg} onChangeConfig={setProviderCfg} />
            )}
          </View>
        </ScrollView>
      ) : hubTab === 'knowledge' ? (
        <AiKnowledgePanel />
      ) : hubTab === 'playground' ? (
        <AiPlaygroundPanel config={providerCfg} />
      ) : (
        <>

      {/* Companion Quick Modules */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hubStrip} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        <TouchableOpacity
          style={[styles.hubChip, { borderColor: theme.primaryGlow, backgroundColor: theme.primarySoft }]}
          onPress={() => setHubTab('setup')}
        >
          <Ionicons name="sparkles" size={14} color={theme.primary} />
          <Text style={[styles.hubChipText, { color: theme.primary }]}>AI Setup</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubChip} onPress={() => router.push('/lifeos/ai/safe-search' as any)}>
          <Ionicons name="search-outline" size={14} color="#38BDF8" />
          <Text style={styles.hubChipText}>Safe Search</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubChip} onPress={() => router.push('/lifeos/ai/notifications' as any)}>
          <Ionicons name="notifications-outline" size={14} color="#10B981" />
          <Text style={styles.hubChipText}>Notification Intel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubChip} onPress={() => router.push('/lifeos/ai/eye-care' as any)}>
          <Ionicons name="eye-outline" size={14} color="#F59E0B" />
          <Text style={styles.hubChipText}>Eye Care</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hubChip} onPress={() => router.push('/lifeos/ai/settings' as any)}>
          <Ionicons name="lock-closed-outline" size={14} color="#A78BFA" />
          <Text style={styles.hubChipText}>Privacy &amp; Undo</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* 6-Domain Live Pulse Strip */}
      {snapshot && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pulseStrip} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <View style={styles.pulseChip}>
            <Text style={styles.pulseLabel}>SCREEN TIME</Text>
            <Text style={styles.pulseVal}>{snapshot.screenTime.formatted}</Text>
          </View>
          <View style={styles.pulseChip}>
            <Text style={styles.pulseLabel}>HABITS</Text>
            <Text style={styles.pulseVal}>{snapshot.habits.completedToday}/{snapshot.habits.total}</Text>
          </View>
          <View style={styles.pulseChip}>
            <Text style={styles.pulseLabel}>TASKS</Text>
            <Text style={styles.pulseVal}>{snapshot.timeline.tasksTodo} pending</Text>
          </View>
          <View style={styles.pulseChip}>
            <Text style={styles.pulseLabel}>SPEND LEFT</Text>
            <Text style={styles.pulseVal}>₹{snapshot.finance.remainingToday}</Text>
          </View>
          <View style={styles.pulseChip}>
            <Text style={styles.pulseLabel}>WATER</Text>
            <Text style={styles.pulseVal}>{snapshot.health.waterMl}ml</Text>
          </View>
        </ScrollView>
      )}

      {/* Chat Feed */}
      <ScrollView style={styles.chatFeed} contentContainerStyle={styles.chatContent} showsVerticalScrollIndicator={false}>
        {briefing && (
          <View style={styles.briefingCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.briefingTitle}>✨ {briefing.title}</Text>
              <TouchableOpacity onPress={() => setBriefing(null)}>
                <Ionicons name="close" size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <Text style={styles.briefingBody}>{briefing.body}</Text>
            <TouchableOpacity
              style={styles.briefingBtn}
              onPress={() => {
                const action = briefing.suggestedAction;
                setBriefing(null);
                void handleSend(action);
              }}
            >
              <Text style={styles.briefingBtnText}>{briefing.suggestedAction}</Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {QUICK_PROMPTS.map((q) => (
            <TouchableOpacity key={q} style={styles.quickChip} onPress={() => void handleSend(q)}>
              <Text style={styles.quickChipText}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {messages.map((m) => (
          <View
            key={m.id}
            style={[styles.msgBubble, m.role === 'user' ? styles.userBubble : styles.aiBubble]}
          >
            <Text style={styles.msgText}>{m.text}</Text>
            {m.provider && <Text style={styles.providerBadge}>{m.provider}</Text>}
            {m.actions && m.actions.length > 0 && (
              <View style={{ marginTop: 8, gap: 4 }}>
                {m.actions.map((act, idx) => (
                  <Text key={`${m.id}_act_${idx}`} style={styles.actionPill}>
                    ✓ {act}
                  </Text>
                ))}
              </View>
            )}
            {m.pendingApprovals && m.pendingApprovals.length > 0 && (
              <View style={{ marginTop: 10, gap: 8 }}>
                {m.pendingApprovals.map((item) => (
                  <View key={item.id} style={styles.approvalBox}>
                    <Text style={styles.approvalLabel}>CATEGORY {item.category} APPROVAL</Text>
                    <Text style={styles.approvalReason}>{item.reason}</Text>
                    <View style={styles.approvalActions}>
                      <TouchableOpacity
                        style={styles.approveBtn}
                        onPress={() => void handleApproveItem(m.id, item)}
                      >
                        <Text style={styles.approveBtnText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => handleDismissApproval(m.id, item.id)}
                      >
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
            {m.pendingPlan && (
              <View style={styles.approvalBox}>
                <Text style={styles.approvalLabel}>MULTI-MODULE PLAN PREVIEW</Text>
                <Text style={styles.planTitle}>{m.pendingPlan.planTitle}</Text>
                {m.pendingPlan.steps.map((step) => (
                  <Text key={step.id} style={styles.planStep}>
                    • [{step.permissionCategory}] {step.description}
                  </Text>
                ))}
                <View style={styles.approvalActions}>
                  <TouchableOpacity
                    style={styles.approveBtn}
                    onPress={() => void handleApprovePlan(m.id, m.pendingPlan!)}
                  >
                    <Text style={styles.approveBtnText}>Approve Plan</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() =>
                      setMessages((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, pendingPlan: undefined } : x))
                      )
                    }
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ))}

        {busy && (
          <View style={[styles.msgBubble, styles.aiBubble, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
            <ActivityIndicator size="small" color="#10B981" />
            <Text style={styles.msgText}>Thinking & executing across modules...</Text>
          </View>
        )}
      </ScrollView>

      {/* Input Bar */}
      <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <TextInput
          style={styles.textInput}
          placeholder="Ask anything or command any module..."
          placeholderTextColor="#64748B"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => void handleSend()}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={() => void handleSend()}>
          <Ionicons name="send" size={18} color="#070A11" />
        </TouchableOpacity>
      </View>
        </>
      )}

      {/* AI Provider & Mascot Customizer Modal */}
      <Modal visible={showSettings} animationType="slide" transparent onRequestClose={() => setShowSettings(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>AI Providers &amp; Mascot Overlay</Text>
              <TouchableOpacity onPress={() => setShowSettings(false)}>
                <Ionicons name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setShowSettings(false);
                  router.push('/lifeos/ai/settings' as any);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.cardBorder,
                  backgroundColor: theme.primarySoft,
                  marginBottom: 14,
                }}
              >
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.primary }}>
                    Floating Kage, Personality &amp; Privacy
                  </Text>
                  <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 1 }}>
                    Always-on bubble · edge peek · module permissions
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.primary} />
              </TouchableOpacity>

              <Text style={styles.sectionLabel}>AI PROVIDER ROUTING</Text>
              <View style={styles.chipRow}>
                {(['auto', 'gemini', 'openrouter', 'local'] as AiProviderMode[]).map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.chip, providerCfg.mode === m && styles.chipActive]}
                    onPress={() => setProviderCfg({ ...providerCfg, mode: m })}
                  >
                    <Text style={[styles.chipText, providerCfg.mode === m && { color: '#10B981' }]}>
                      {m.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Gemini API Key</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="AIza..."
                placeholderTextColor="#475569"
                secureTextEntry
                value={providerCfg.geminiApiKey}
                onChangeText={(v) => setProviderCfg({ ...providerCfg, geminiApiKey: v })}
              />
              <Text style={styles.fieldLabel}>Gemini Model</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="gemini-2.5-flash"
                placeholderTextColor="#475569"
                value={providerCfg.geminiModel}
                onChangeText={(v) => setProviderCfg({ ...providerCfg, geminiModel: v })}
              />

              <Text style={styles.fieldLabel}>OpenRouter API Key</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="sk-or-v1-..."
                placeholderTextColor="#475569"
                secureTextEntry
                value={providerCfg.openrouterApiKey}
                onChangeText={(v) => setProviderCfg({ ...providerCfg, openrouterApiKey: v })}
              />
              <Text style={styles.fieldLabel}>OpenRouter Model</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="google/gemini-2.5-flash"
                placeholderTextColor="#475569"
                value={providerCfg.openrouterModel}
                onChangeText={(v) => setProviderCfg({ ...providerCfg, openrouterModel: v })}
              />

              <Text style={[styles.sectionLabel, { marginTop: 14 }]}>MASCOT OVERLAY &amp; CUSTOM MESSAGE</Text>
              <View style={styles.chipRow}>
                {([
                  { id: 'friendly_buddy', label: 'Buddy' },
                  { id: 'strict_sensei', label: 'Sensei' },
                  { id: 'hype_coach', label: 'Hype' },
                  { id: 'calm_monk', label: 'Monk' },
                ] as { id: MascotTone; label: string }[]).map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.chip, personaCfg.tone === t.id && styles.chipActive]}
                    onPress={() => setPersonaCfg({ ...personaCfg, tone: t.id })}
                  >
                    <Text style={[styles.chipText, personaCfg.tone === t.id && { color: '#10B981' }]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Mascot Arrival Sound</Text>
              <View style={styles.chipRow}>
                {([
                  { id: 'chime', label: 'Sensei Chime' },
                  { id: 'bell', label: 'Zen Bell' },
                  { id: 'system', label: 'System' },
                  { id: 'silent', label: 'Silent' },
                ] as { id: MascotSoundMode; label: string }[]).map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.chip, (personaCfg.soundMode ?? 'chime') === s.id && styles.chipActive]}
                    onPress={() => setPersonaCfg({ ...personaCfg, soundMode: s.id })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        (personaCfg.soundMode ?? 'chime') === s.id && { color: '#10B981' },
                      ]}
                    >
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Custom Mascot Popup Message ({'{title}'})</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Hey! {title} is starting now!"
                placeholderTextColor="#475569"
                value={personaCfg.customPopupTemplate}
                onChangeText={(v) => setPersonaCfg({ ...personaCfg, customPopupTemplate: v })}
              />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={async () => {
                    if (!overlayAllowed) {
                      await requestMascotOverlayPermission();
                      setOverlayAllowed(await canDrawMascotOverlay());
                    } else {
                      await showMascotPopupNow('6:00 PM Meeting Task', personaCfg.customPopupTemplate);
                    }
                  }}
                >
                  <MaterialCommunityIcons name="ninja" size={16} color="#38BDF8" />
                  <Text style={styles.secondaryBtnText}>
                    {overlayAllowed ? 'Test Mascot Now' : 'Allow Overlay'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={async () => {
                    const next = new Date(Date.now() + 10_000);
                    await scheduleMascotPopup({
                      id: 'test_10s',
                      triggerAt: next,
                      title: '6:00 PM Meeting Task',
                      customMessage: personaCfg.customPopupTemplate,
                    });
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Test in 10s</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveSettings}>
                <Text style={styles.saveBtnText}>Save AI &amp; Mascot Settings</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Conversation History Modal */}
      <Modal
        visible={showHistoryModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowHistoryModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Conversation History</Text>
              <TouchableOpacity onPress={() => setShowHistoryModal(false)}>
                <Ionicons name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {conversations.length === 0 ? (
                <Text style={{ color: '#94A3B8', fontSize: 13, paddingVertical: 20 }}>
                  No saved conversations yet.
                </Text>
              ) : (
                conversations.map((conv) => {
                  const isCurrent = conv.id === activeConvId;
                  return (
                    <View
                      key={conv.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingVertical: 12,
                        borderBottomWidth: 1,
                        borderBottomColor: 'rgba(255,255,255,0.06)',
                      }}
                    >
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => {
                          void setActiveConversationId(conv.id).then(() => {
                            setActiveConvId(conv.id);
                            setMessages(
                              conv.messages.length > 0
                                ? conv.messages.map((m) => ({
                                    id: m.id,
                                    role: m.role,
                                    text: m.text,
                                    provider: m.provider,
                                    actions: m.actions,
                                  }))
                                : [
                                    {
                                      id: 'welcome',
                                      role: 'assistant',
                                      text: 'Continue your conversation.',
                                      provider: 'System',
                                    },
                                  ]
                            );
                            setShowHistoryModal(false);
                            setHubTab('chat');
                          });
                        }}
                      >
                        <Text
                          style={{
                            color: isCurrent ? '#10B981' : '#F8FAFC',
                            fontSize: 13.5,
                            fontWeight: '700',
                          }}
                          numberOfLines={1}
                        >
                          {conv.title}
                        </Text>
                        <Text style={{ color: '#64748B', fontSize: 11, marginTop: 2 }}>
                          {conv.messages.length} turns · {conv.updatedAt.slice(0, 10)}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          void deleteConversation(conv.id).then(setConversations);
                        }}
                      >
                        <Ionicons name="trash-outline" size={18} color="#64748B" />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  headerSub: { color: theme.textMuted, fontSize: 11, fontWeight: '600', marginTop: 1 },
  hubTabRow: {
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: 16,
    padding: 4,
    borderRadius: 999,
    backgroundColor: theme.glassChipBg ?? theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 10,
  },
  hubTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 999,
  },
  hubTabBtnActive: {
    backgroundColor: theme.primary,
  },
  hubTabText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  hubTabTextActive: {
    color: theme.primaryText,
    fontWeight: '800',
  },
  pulseStrip: { maxHeight: 58, marginBottom: 6 },
  pulseChip: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  pulseLabel: { color: theme.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  pulseVal: { color: theme.textPrimary, fontSize: 13, fontWeight: '800', marginTop: 2 },
  chatFeed: { flex: 1 },
  chatContent: { padding: 16, paddingBottom: 24, gap: 10 },
  quickChip: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginRight: 8,
  },
  quickChipText: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
  msgBubble: { borderRadius: 16, padding: 12, maxWidth: '88%' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: theme.cardBorder },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderWidth: 1, borderColor: theme.cardBorder },
  providerBadge: { color: theme.textMuted, fontSize: 8.5, fontWeight: '600', marginTop: 4, textAlign: 'right' },
  msgText: { color: theme.textPrimary, fontSize: 13.5, lineHeight: 19 },
  actionPill: { color: theme.info, fontSize: 11.5, fontWeight: '700' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 0,
    backgroundColor: 'transparent',
  },
  textInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    color: theme.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.85)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  sectionLabel: { color: theme.info, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, marginBottom: 8 },
  fieldLabel: { color: theme.textSecondary, fontSize: 11, fontWeight: '700', marginTop: 8, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  chipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.14)' },
  chipText: { color: theme.textSecondary, fontSize: 11, fontWeight: '800' },
  modalInput: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: theme.textPrimary,
    fontSize: 13,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
    borderRadius: 12,
    paddingVertical: 11,
  },
  secondaryBtnText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 20,
  },
  saveBtnText: { color: theme.bg, fontSize: 14, fontWeight: '800' },
  hubStrip: { maxHeight: 42, marginBottom: 6 },
  hubChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  hubChipText: { color: theme.textPrimary, fontSize: 11.5, fontWeight: '700' },
  briefingCard: {
    backgroundColor: '#0B1628',
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    gap: 6,
    marginBottom: 8,
  },
  briefingTitle: { color: '#93C5FD', fontSize: 13, fontWeight: '800' },
  briefingBody: { color: theme.textPrimary, fontSize: 12.5, lineHeight: 18 },
  briefingBtn: {
    alignSelf: 'flex-start',
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 2,
  },
  briefingBtnText: { color: theme.bg, fontSize: 11, fontWeight: '800' },
  approvalBox: {
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.warning,
    gap: 6,
  },
  approvalLabel: { color: theme.warning, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  approvalReason: { color: theme.textPrimary, fontSize: 12 },
  planTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
  planStep: { color: theme.textSecondary, fontSize: 11.5, lineHeight: 16 },
  approvalActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  approveBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  approveBtnText: { color: theme.bg, fontSize: 11.5, fontWeight: '800' },
  cancelBtn: {
    backgroundColor: theme.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  cancelBtnText: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
});
