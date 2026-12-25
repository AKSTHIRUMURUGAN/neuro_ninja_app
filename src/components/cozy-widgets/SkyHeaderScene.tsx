import React, { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import {
  fetchLiveWeather,
  getCachedWeather,
  getSkyPhaseForHour,
  getWeatherIconName,
  pickDailyQuote,
  type LiveWeather,
  type SkyPhase,
  type WeatherCondition,
} from '../../services/weather/weather-service';

const SKY_BANNERS: Record<SkyPhase, ImageSource> = {
  morning: require('../../../assets/sky/sky_morning.webp'),
  day: require('../../../assets/sky/sky_day.webp'),
  evening: require('../../../assets/sky/sky_evening.webp'),
  night: require('../../../assets/sky/sky_night.webp'),
};

const PREVIEW_CYCLE: ('auto' | SkyPhase | 'rain')[] = [
  'auto',
  'morning',
  'day',
  'evening',
  'night',
  'rain',
];

const STARS = [
  { x: '16%', y: '18%', r: 1.5 },
  { x: '31%', y: '12%', r: 1.1 },
  { x: '48%', y: '22%', r: 1.6 },
  { x: '64%', y: '14%', r: 1.3 },
  { x: '78%', y: '25%', r: 1.8 },
  { x: '88%', y: '15%', r: 1.2 },
  { x: '56%', y: '34%', r: 1.0 },
  { x: '71%', y: '38%', r: 1.1 },
];

const RAIN_DROPS = [
  { x: 18, y: -12 }, { x: 54, y: -42 }, { x: 96, y: -20 }, { x: 138, y: -56 },
  { x: 178, y: -8 }, { x: 222, y: -38 }, { x: 266, y: -18 }, { x: 308, y: -48 },
  { x: 344, y: -14 }, { x: 76, y: 24 }, { x: 162, y: 12 }, { x: 248, y: 28 },
  { x: 326, y: 18 },
];

interface SkyHeaderSceneProps {
  eyeShieldActive?: boolean;
  height?: number;
  showWeatherPill?: boolean;
  showQuote?: boolean;
  children: React.ReactNode;
}

export function SkyHeaderScene({
  eyeShieldActive = false,
  height = 132,
  showWeatherPill = true,
  showQuote = true,
  children,
}: SkyHeaderSceneProps) {
  const { theme } = useNinjaTheme();
  const { language } = usePersonalityLanguage();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [weather, setWeather] = useState<LiveWeather | null>(null);
  const [previewMode, setPreviewMode] = useState<'auto' | SkyPhase | 'rain'>('auto');
  const [quoteIdx, setQuoteIdx] = useState(0);

  // UI-thread animations
  const [bannerFade] = useState(() => new Animated.Value(1));
  const [twinkle] = useState(() => new Animated.Value(0.45));
  const [cloudDriftSlow] = useState(() => new Animated.Value(0));
  const [cloudDriftFast] = useState(() => new Animated.Value(0));
  const [rainFall] = useState(() => new Animated.Value(0));
  const [celestialBob] = useState(() => new Animated.Value(0));

  const hour = new Date().getHours();
  const autoPhase = getSkyPhaseForHour(hour);
  const activePhase: SkyPhase =
    previewMode === 'auto'
      ? autoPhase
      : previewMode === 'rain'
        ? 'night'
        : previewMode;

  const activeCondition: WeatherCondition =
    previewMode === 'rain'
      ? 'rain'
      : weather?.condition ?? (activePhase === 'night' ? 'clear' : 'partly_cloudy');

  const isNight = activePhase === 'night';
  const showStars = isNight && activeCondition !== 'rain' && activeCondition !== 'storm';
  const showClouds =
    activeCondition === 'partly_cloudy' ||
    activeCondition === 'cloudy' ||
    activeCondition === 'rain' ||
    activeCondition === 'storm' ||
    activeCondition === 'fog';
  const showRain = activeCondition === 'rain' || activeCondition === 'storm';

  // Load cached weather instantly, then refresh from Open-Meteo
  const refreshWeather = useCallback(async (force = false) => {
    if (!force) {
      const cached = await getCachedWeather();
      if (cached) setWeather(cached);
    }
    const fresh = await fetchLiveWeather(force);
    if (fresh) setWeather(fresh);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshWeather(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshWeather]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  // Crossfade banner on phase switch
  useEffect(() => {
    bannerFade.setValue(0.65);
    Animated.timing(bannerFade, {
      toValue: 1,
      duration: 250,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [activePhase, bannerFade]);

  // Multi-layer weather & celestial loops
  useEffect(() => {
    if (reduceMotion) {
      twinkle.setValue(0.8);
      cloudDriftSlow.setValue(0);
      cloudDriftFast.setValue(0);
      rainFall.setValue(0);
      celestialBob.setValue(0);
      return;
    }

    const loops: Animated.CompositeAnimation[] = [];

    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(celestialBob, {
          toValue: -5,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(celestialBob, {
          toValue: 0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loops.push(bobLoop);

    if (showStars) {
      const starLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(twinkle, { toValue: 1, duration: 1500, useNativeDriver: true }),
          Animated.timing(twinkle, { toValue: 0.35, duration: 1500, useNativeDriver: true }),
        ])
      );
      loops.push(starLoop);
    }

    if (showClouds) {
      const slowLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(cloudDriftSlow, {
            toValue: 28,
            duration: 16000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(cloudDriftSlow, {
            toValue: -20,
            duration: 16000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
      const fastLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(cloudDriftFast, {
            toValue: -34,
            duration: 11000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(cloudDriftFast, {
            toValue: 24,
            duration: 11000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
      loops.push(slowLoop, fastLoop);
    }

    if (showRain) {
      const rainLoop = Animated.loop(
        Animated.timing(rainFall, {
          toValue: 1,
          duration: 950,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        })
      );
      loops.push(rainLoop);
    }

    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [
    celestialBob,
    cloudDriftFast,
    cloudDriftSlow,
    rainFall,
    reduceMotion,
    showClouds,
    showRain,
    showStars,
    twinkle,
  ]);

  const handleLongPressCycle = () => {
    void Haptics.selectionAsync();
    setPreviewMode((prev) => {
      const idx = PREVIEW_CYCLE.indexOf(prev);
      return PREVIEW_CYCLE[(idx + 1) % PREVIEW_CYCLE.length];
    });
    setQuoteIdx((q) => q + 1);
  };

  const rainTranslateY = rainFall.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 96],
  });
  const rainTranslateX = rainFall.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });

  const scrimOpacity = activePhase === 'day' ? 0.3 : activePhase === 'morning' ? 0.24 : 0.16;
  const quoteText = pickDailyQuote(language === 'tanglish', quoteIdx);

  return (
    <Pressable
      onLongPress={handleLongPressCycle}
      delayLongPress={500}
      style={[styles.container, { height }]}
    >
      {/* LAYER 1: Nano Banana Cozy Sky Banner */}
      <Animated.View style={[styles.layerFill, { opacity: bannerFade }]}>
        <Image
          source={SKY_BANNERS[activePhase]}
          style={styles.layerFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={350}
        />
      </Animated.View>

      {/* LAYER 2: Celestial Sun / Crescent Moon */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.celestialWrap,
          {
            right: isNight ? 62 : 70,
            top: activePhase === 'evening' ? 42 : 24,
            transform: [{ translateY: celestialBob }],
          },
        ]}
      >
        <Svg width={44} height={44} viewBox="0 0 44 44">
          {isNight ? (
            <Path
              d="M28 10 A12 12 0 1 0 36 28 A9.5 9.5 0 1 1 28 10 Z"
              fill="#FFFDF2"
              opacity={0.9}
            />
          ) : (
            <>
              <Circle cx={22} cy={22} r={18} fill="#FFE8A3" opacity={0.28} />
              <Circle cx={22} cy={22} r={11} fill="#FFF5C2" opacity={0.95} />
            </>
          )}
        </Svg>
      </Animated.View>

      {/* LAYER 3A: Twinkling Stars */}
      {showStars && (
        <Animated.View pointerEvents="none" style={[styles.layerFill, { opacity: twinkle }]}>
          <Svg width="100%" height="100%">
            {STARS.map((s, idx) => (
              <Circle key={idx} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" opacity={0.9} />
            ))}
          </Svg>
        </Animated.View>
      )}

      {/* LAYER 3B: Drifting Parallax Clouds */}
      {showClouds && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.layerFill,
              { transform: [{ translateX: cloudDriftSlow }], opacity: isNight ? 0.22 : 0.32 },
            ]}
          >
            <Svg width="100%" height="100%">
              <Ellipse cx="76%" cy="88%" rx="26%" ry="26%" fill="#FFFFFF" />
              <Ellipse cx="24%" cy="96%" rx="22%" ry="20%" fill="#FFFFFF" />
            </Svg>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.layerFill,
              { transform: [{ translateX: cloudDriftFast }], opacity: isNight ? 0.14 : 0.22 },
            ]}
          >
            <Svg width="100%" height="100%">
              <Ellipse cx="58%" cy="92%" rx="20%" ry="18%" fill="#FFFFFF" />
            </Svg>
          </Animated.View>
        </>
      )}

      {/* LAYER 3C: Animated Rain Streaks */}
      {showRain && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.layerFill,
            {
              transform: [{ translateY: rainTranslateY }, { translateX: rainTranslateX }],
              opacity: 0.55,
            },
          ]}
        >
          <Svg width="100%" height="100%">
            {RAIN_DROPS.map((d, i) => (
              <Line
                key={i}
                x1={d.x}
                y1={d.y}
                x2={d.x - 6}
                y2={d.y + 18}
                stroke="#E0F2FE"
                strokeWidth={1.3}
                strokeLinecap="round"
              />
            ))}
          </Svg>
        </Animated.View>
      )}

      {/* LAYER 4: Readability Scrim + Eye Shield Overlay */}
      <View
        pointerEvents="none"
        style={[
          styles.layerFill,
          { backgroundColor: `rgba(10, 14, 28, ${scrimOpacity})` },
        ]}
      />
      {eyeShieldActive && (
        <View
          pointerEvents="none"
          style={[styles.layerFill, { backgroundColor: 'rgba(218, 124, 34, 0.26)' }]}
        />
      )}

      {/* LAYER 5: Foreground Content */}
      <View style={styles.content}>{children}</View>

      {/* Live Weather Temp Pill (bottom-right) */}
      {showWeatherPill && (
        <TouchableOpacity
          style={[
            styles.weatherPill,
            {
              backgroundColor: 'rgba(0,0,0,0.28)',
              borderColor: 'rgba(255,255,255,0.24)',
            },
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            void refreshWeather(true);
          }}
          activeOpacity={0.75}
        >
          <Ionicons
            name={getWeatherIconName(activeCondition, isNight) as any}
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.weatherText}>
            {previewMode !== 'auto'
              ? `${previewMode.charAt(0).toUpperCase() + previewMode.slice(1)}`
              : weather
                ? `${weather.tempC}°C · ${weather.conditionLabel}`
                : activePhase.charAt(0).toUpperCase() + activePhase.slice(1)}
          </Text>
        </TouchableOpacity>
      )}

      {/* Subtle Calm Daily Quote (bottom-left) */}
      {showQuote && (
        <Text
          style={[
            styles.quoteText,
            { color: theme.isDark ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.88)' },
          ]}
          numberOfLines={1}
        >
          {quoteText}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 10,
  },
  layerFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  celestialWrap: {
    position: 'absolute',
  },
  content: {
    flex: 1,
    zIndex: 2,
    paddingBottom: 18,
  },
  weatherPill: {
    position: 'absolute',
    right: 12,
    bottom: 8,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  weatherText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  quoteText: {
    position: 'absolute',
    left: 14,
    right: 124,
    bottom: 9,
    zIndex: 4,
    fontSize: 10.5,
    fontWeight: '600',
    fontStyle: 'italic',
  },
});
