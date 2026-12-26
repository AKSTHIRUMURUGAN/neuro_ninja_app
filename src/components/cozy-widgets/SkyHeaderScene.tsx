import React, { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import {
  clearSavedWeatherLocation,
  detectAndSaveIpLocation,
  fetchLiveWeather,
  getCachedWeather,
  getSkyPhaseForHour,
  pickDailyQuote,
  searchCities,
  setSavedWeatherLocation,
  type CitySearchResult,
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

const WEATHER_ASSETS = {
  sun_morning: require('../../../assets/weather/sun_morning.webp'),
  sun_day: require('../../../assets/weather/sun_day.webp'),
  sun_evening: require('../../../assets/weather/sun_evening.webp'),
  moon_night: require('../../../assets/weather/moon_night.webp'),
  partly_cloudy: require('../../../assets/weather/weather_partly_cloudy.webp'),
  cloudy: require('../../../assets/weather/weather_cloudy.webp'),
  rain: require('../../../assets/weather/weather_rain.webp'),
  storm: require('../../../assets/weather/weather_storm.webp'),
  cloud_1: require('../../../assets/weather/cloud_1.webp'),
  cloud_2: require('../../../assets/weather/cloud_2.webp'),
  cloud_3: require('../../../assets/weather/cloud_3.webp'),
};

const RAIN_FRAMES: ImageSource[] = [
  require('../../../assets/weather/rain_frame_0.webp'),
  require('../../../assets/weather/rain_frame_1.webp'),
  require('../../../assets/weather/rain_frame_2.webp'),
  require('../../../assets/weather/rain_frame_3.webp'),
];

function resolveCozyWeatherAsset(condition: WeatherCondition, phase: SkyPhase): ImageSource {
  if (condition === 'rain') return WEATHER_ASSETS.rain;
  if (condition === 'storm') return WEATHER_ASSETS.storm;
  if (condition === 'cloudy' || condition === 'fog') return WEATHER_ASSETS.cloudy;
  if (phase === 'night') return WEATHER_ASSETS.moon_night;
  if (condition === 'partly_cloudy') return WEATHER_ASSETS.partly_cloudy;
  if (phase === 'morning') return WEATHER_ASSETS.sun_morning;
  if (phase === 'evening') return WEATHER_ASSETS.sun_evening;
  return WEATHER_ASSETS.sun_day;
}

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

  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [rainFrameIdx, setRainFrameIdx] = useState(0);

  const activeCondition: WeatherCondition =
    previewMode === 'rain'
      ? 'rain'
      : weather?.condition ?? (activePhase === 'night' ? 'clear' : 'partly_cloudy');

  const isNight = activePhase === 'night';
  const celestialAsset = resolveCozyWeatherAsset(activeCondition, activePhase);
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

  useEffect(() => {
    if (!showRain || reduceMotion) return;
    const t = setInterval(() => {
      setRainFrameIdx((prev) => (prev + 1) % RAIN_FRAMES.length);
    }, 115);
    return () => clearInterval(t);
  }, [showRain, reduceMotion]);

  const handleCitySearch = async (text: string) => {
    setCityQuery(text);
    if (text.trim().length < 2) {
      setCityResults([]);
      return;
    }
    setSearchingCity(true);
    try {
      const list = await searchCities(text);
      setCityResults(list);
    } finally {
      setSearchingCity(false);
    }
  };

  const handleSelectCity = async (item: CitySearchResult) => {
    void Haptics.selectionAsync();
    await setSavedWeatherLocation({
      mode: 'manual',
      lat: item.lat,
      lon: item.lon,
      city: item.name,
    });
    setCityModalOpen(false);
    await refreshWeather(true);
  };

  const handleAutoDetect = async () => {
    void Haptics.selectionAsync();
    setSearchingCity(true);
    try {
      const saved = await detectAndSaveIpLocation();
      if (saved) {
        setCityModalOpen(false);
        await refreshWeather(true);
      }
    } finally {
      setSearchingCity(false);
    }
  };

  const handleClearCity = async () => {
    void Haptics.selectionAsync();
    await clearSavedWeatherLocation();
    setWeather(null);
    setCityModalOpen(false);
  };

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

      {/* LAYER 2: Cozy Painted Celestial / Weather Asset */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.celestialWrap,
          {
            right: isNight ? 52 : 58,
            top: activePhase === 'evening' ? 32 : 14,
            transform: [{ translateY: celestialBob }],
          },
        ]}
      >
        <Image
          source={celestialAsset}
          style={{ width: 64, height: 64 }}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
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

      {/* LAYER 3B: Drifting Volumetric Parallax Clouds */}
      {showClouds && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.layerFill,
              {
                transform: [{ translateX: cloudDriftSlow }],
                opacity: isNight ? 0.42 : 0.78,
              },
            ]}
          >
            <Image
              source={WEATHER_ASSETS.cloud_1}
              style={{ position: 'absolute', right: -10, bottom: -6, width: 170, height: 74 }}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
            <Image
              source={WEATHER_ASSETS.cloud_2}
              style={{ position: 'absolute', left: 10, bottom: -10, width: 150, height: 66 }}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.layerFill,
              {
                transform: [{ translateX: cloudDriftFast }],
                opacity: isNight ? 0.32 : 0.62,
              },
            ]}
          >
            <Image
              source={WEATHER_ASSETS.cloud_3}
              style={{ position: 'absolute', left: '34%', bottom: -4, width: 155, height: 68 }}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </Animated.View>
        </>
      )}

      {/* LAYER 3C: Live Animated Rain Overlay Sprite Sheet */}
      {showRain && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.layerFill,
            {
              transform: [{ translateY: rainTranslateY }, { translateX: rainTranslateX }],
              opacity: 0.78,
            },
          ]}
        >
          <Image
            source={RAIN_FRAMES[rainFrameIdx]}
            style={styles.layerFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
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
              backgroundColor: 'rgba(0,0,0,0.3)',
              borderColor: 'rgba(255,255,255,0.24)',
            },
          ]}
          onPress={() => {
            void Haptics.selectionAsync();
            setCityModalOpen(true);
          }}
          activeOpacity={0.75}
        >
          <Image
            source={celestialAsset}
            style={{ width: 16, height: 16 }}
            contentFit="contain"
          />
          <Text style={styles.weatherText}>
            {previewMode !== 'auto'
              ? `${previewMode.charAt(0).toUpperCase() + previewMode.slice(1)}`
              : weather
                ? `${weather.tempC}°C · ${weather.city || weather.conditionLabel}`
                : 'Set City'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Cozy City Picker Modal */}
      <Modal
        visible={cityModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCityModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }}
            activeOpacity={1}
            onPress={() => setCityModalOpen(false)}
          />
          <View
            style={{
              backgroundColor: theme.bg,
              borderTopLeftRadius: 26,
              borderTopRightRadius: 26,
              borderTopWidth: 1,
              borderColor: theme.cardBorder,
              padding: 18,
              maxHeight: '72%',
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Image source={celestialAsset} style={{ width: 26, height: 26 }} contentFit="contain" />
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                  Dojo Weather Location
                </Text>
              </View>
              <TouchableOpacity onPress={() => setCityModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={cityQuery}
              onChangeText={(t) => void handleCitySearch(t)}
              placeholder="Search your city (e.g. Chennai, Bengaluru)..."
              placeholderTextColor={theme.textMuted}
              style={{
                height: 44,
                borderRadius: 14,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.cardBorder,
                paddingHorizontal: 14,
                color: theme.textPrimary,
                fontSize: 14,
              }}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => void handleAutoDetect()}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: theme.primary,
                  borderRadius: 12,
                  paddingVertical: 10,
                }}
              >
                <Ionicons name="locate" size={16} color={theme.primaryText} />
                <Text style={{ color: theme.primaryText, fontSize: 13, fontWeight: '800' }}>
                  Auto-detect City
                </Text>
              </TouchableOpacity>
              {weather && (
                <TouchableOpacity
                  onPress={() => void handleClearCity()}
                  style={{
                    paddingHorizontal: 14,
                    borderRadius: 12,
                    backgroundColor: theme.card,
                    borderWidth: 1,
                    borderColor: theme.cardBorder,
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' }}>
                    Clear
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {searchingCity && <ActivityIndicator size="small" color={theme.primary} />}

            <ScrollView style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
              {cityResults.map((c, idx) => (
                <TouchableOpacity
                  key={`${c.name}_${c.lat}_${idx}`}
                  onPress={() => void handleSelectCity(c)}
                  style={{
                    paddingVertical: 12,
                    paddingHorizontal: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: theme.cardBorder,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary }}>
                    {c.name}
                    {c.admin1 ? `, ${c.admin1}` : ''}
                    {c.country ? ` · ${c.country}` : ''}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
