import AsyncStorage from '@react-native-async-storage/async-storage';

export type WeatherCondition =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'storm';

export type SkyPhase = 'morning' | 'day' | 'evening' | 'night';

export interface LiveWeather {
  tempC: number;
  condition: WeatherCondition;
  conditionLabel: string;
  city: string | null;
  isDay: boolean;
  fetchedAtMs: number;
}

const WEATHER_CACHE_KEY = '@nn_weather_cache_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function getSkyPhaseForHour(hour: number): SkyPhase {
  if (hour >= 5 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

export function mapWmoCode(code: number): { condition: WeatherCondition; label: string } {
  if (code === 0) return { condition: 'clear', label: 'Clear' };
  if (code === 1 || code === 2) return { condition: 'partly_cloudy', label: 'Partly Cloudy' };
  if (code === 3) return { condition: 'cloudy', label: 'Cloudy' };
  if (code === 45 || code === 48) return { condition: 'fog', label: 'Misty' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Rain' };
  }
  if (code >= 71 && code <= 77) return { condition: 'cloudy', label: 'Chilly' };
  if (code >= 85 && code <= 86) return { condition: 'cloudy', label: 'Showers' };
  if (code >= 95 && code <= 99) return { condition: 'storm', label: 'Storm' };
  return { condition: 'clear', label: 'Clear' };
}

export function getWeatherIconName(condition: WeatherCondition, isNight: boolean): string {
  switch (condition) {
    case 'clear':
      return isNight ? 'moon' : 'sunny';
    case 'partly_cloudy':
      return isNight ? 'cloudy-night' : 'partly-sunny';
    case 'cloudy':
      return 'cloud';
    case 'fog':
      return 'cloud-outline';
    case 'rain':
      return 'rainy';
    case 'storm':
      return 'thunderstorm';
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchApproxCoords(): Promise<{ lat: number; lon: number; city: string | null } | null> {
  const geo = await fetchJsonWithTimeout('https://get.geojs.io/v1/ip/geo.json');
  if (geo && geo.latitude && geo.longitude) {
    const lat = parseFloat(String(geo.latitude));
    const lon = parseFloat(String(geo.longitude));
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { lat, lon, city: typeof geo.city === 'string' ? geo.city : null };
    }
  }

  const ipapi = await fetchJsonWithTimeout('https://ipapi.co/json/');
  if (ipapi && Number.isFinite(ipapi.latitude) && Number.isFinite(ipapi.longitude)) {
    return {
      lat: Number(ipapi.latitude),
      lon: Number(ipapi.longitude),
      city: typeof ipapi.city === 'string' ? ipapi.city : null,
    };
  }

  return null;
}

export async function getCachedWeather(): Promise<LiveWeather | null> {
  try {
    const raw = await AsyncStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LiveWeather;
  } catch {
    return null;
  }
}

/**
 * Fetches live temperature & weather condition via free, no-token Open-Meteo API
 * using coarse IP geolocation (zero native permissions or APK rebuild required).
 */
export async function fetchLiveWeather(forceRefresh = false): Promise<LiveWeather | null> {
  const cached = await getCachedWeather();
  if (!forceRefresh && cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    return cached;
  }

  const coords = await fetchApproxCoords();
  if (!coords) return cached;

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}` +
    '&current=temperature_2m,weather_code,is_day&timezone=auto';
  const data = await fetchJsonWithTimeout(url, 5500);
  const current = data?.current;
  if (!current || typeof current.temperature_2m !== 'number') {
    return cached;
  }

  const mapped = mapWmoCode(Number(current.weather_code ?? 0));
  const result: LiveWeather = {
    tempC: Math.round(current.temperature_2m),
    condition: mapped.condition,
    conditionLabel: mapped.label,
    city: coords.city,
    isDay: Number(current.is_day ?? 1) === 1,
    fetchedAtMs: Date.now(),
  };

  try {
    await AsyncStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(result));
  } catch {
    // Non-fatal
  }
  return result;
}

export const CALM_QUOTES_EN = [
  'Small calm steps build big days.',
  'Protect your attention like gold.',
  'One focused block changes everything.',
  'Breathe first, scroll never.',
  'Progress beats perfection today.',
  'Quiet mind, sharp execution.',
];

export const CALM_QUOTES_TANGLISH = [
  'Konjam konjam ah podhum bro.',
  'Focus onnu dhaan real superpower.',
  'Scroll illa, calm ah start pannu.',
  'Inniku oru step edutha podhum.',
  'Mind calm na work semma ah pogum.',
];

export function pickDailyQuote(isTanglish: boolean, offset = 0): string {
  const list = isTanglish ? CALM_QUOTES_TANGLISH : CALM_QUOTES_EN;
  const daySeed = new Date().getDate();
  return list[(daySeed + offset) % list.length];
}
