import { useEffect, useState } from 'react';

export type BotTier = 'rookie' | 'club' | 'master' | 'sensei';

export interface BotConfig {
  tier: BotTier;
  label: string;
  elo: number;
  ptsPerTick: [number, number];
  tickMs: number;
  targetDurationSec: number;
}

export const BOT_TIERS: Record<BotTier, BotConfig> = {
  rookie: { tier: 'rookie', label: 'Rookie Bot', elo: 800, ptsPerTick: [25, 55], tickMs: 2200, targetDurationSec: 55 },
  club: { tier: 'club', label: 'Club Bot', elo: 1200, ptsPerTick: [45, 85], tickMs: 1800, targetDurationSec: 40 },
  master: { tier: 'master', label: 'Master Bot', elo: 1650, ptsPerTick: [65, 115], tickMs: 1400, targetDurationSec: 28 },
  sensei: { tier: 'sensei', label: 'Sensei AI', elo: 2100, ptsPerTick: [90, 150], tickMs: 1100, targetDurationSec: 20 },
};

export function useBotOpponent(tier: BotTier | undefined, active: boolean) {
  const [botScore, setBotScore] = useState(0);
  const [botProgress, setBotProgress] = useState(0);
  const [botFinished, setBotFinished] = useState(false);

  useEffect(() => {
    if (!tier || !active) return;
    const cfg = BOT_TIERS[tier];
    const stepPct = Math.max(4, Math.round(100 / (cfg.targetDurationSec / (cfg.tickMs / 1000))));
    const iv = setInterval(() => {
      setBotProgress((p) => {
        if (p >= 100) {
          setBotFinished(true);
          return 100;
        }
        const next = Math.min(100, p + stepPct);
        if (next >= 100) setBotFinished(true);
        return next;
      });
      setBotScore((s) => {
        const [min, max] = cfg.ptsPerTick;
        const gain = min + Math.floor(Math.random() * (max - min + 1));
        return s + gain;
      });
    }, cfg.tickMs);
    return () => clearInterval(iv);
  }, [tier, active]);

  return {
    config: tier ? BOT_TIERS[tier] : null,
    botScore,
    botProgress,
    botFinished,
  };
}
