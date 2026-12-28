export type AlarmWallpaperCategory =
  | 'Calm Morning'
  | 'Nature'
  | 'Ninja Dojo'
  | 'Loud & Tactical'
  | 'Simple';

export interface AlarmWallpaperItem {
  id: string;
  title: string;
  category: AlarmWallpaperCategory;
  image?: any;
  bgColor: string;
  pairedSoundId: string;
  pairedSoundLabel: string;
}

export const ALARM_WALLPAPERS: AlarmWallpaperItem[] = [
  {
    id: 'morning_forest',
    title: 'Morning Birds',
    category: 'Nature',
    image: require('../../../assets/alarm-wallpapers/wallpaper_morning_forest.png'),
    bgColor: '#0F2E1E',
    pairedSoundId: 'morning_birds',
    pairedSoundLabel: 'Dawn Chorus Birds',
  },
  {
    id: 'bamboo_mist',
    title: 'Bamboo Mist',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_bamboo_mist.png'),
    bgColor: '#103024',
    pairedSoundId: 'bamboo_flute',
    pairedSoundLabel: 'Bamboo Flute',
  },
  {
    id: 'rainy_window',
    title: 'Rainy Dojo Window',
    category: 'Nature',
    image: require('../../../assets/alarm-wallpapers/wallpaper_rainy_window.png'),
    bgColor: '#121C2D',
    pairedSoundId: 'ambient_rain',
    pairedSoundLabel: 'Soft Dojo Rain',
  },
  {
    id: 'ocean_cliff',
    title: 'Ocean Cove',
    category: 'Nature',
    image: require('../../../assets/alarm-wallpapers/wallpaper_ocean_cliff.png'),
    bgColor: '#0C4A6E',
    pairedSoundId: 'ambient_ocean',
    pairedSoundLabel: 'Ocean Waves',
  },
  {
    id: 'sunrise_ocean',
    title: 'Sunrise Horizon',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_sunrise_ocean.png'),
    bgColor: '#2B1810',
    pairedSoundId: 'lo_fi_sunrise',
    pairedSoundLabel: 'Warm Sunrise Keys',
  },
  {
    id: 'sakura_path',
    title: 'Cherry Blossom',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_sakura_path.png'),
    bgColor: '#1E293B',
    pairedSoundId: 'gentle_rise',
    pairedSoundLabel: 'Gentle Dawn Rise',
  },
  {
    id: 'starry_camp',
    title: 'Starry Lakeside',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_starry_camp.png'),
    bgColor: '#070C1C',
    pairedSoundId: 'crystal_chime',
    pairedSoundLabel: 'Starlight Chimes',
  },
  {
    id: 'ninja_dawn',
    title: 'Kage Wake-Up',
    category: 'Ninja Dojo',
    image: require('../../../assets/alarm-wallpapers/wallpaper_ninja_dawn.png'),
    bgColor: '#3B1D5A',
    pairedSoundId: 'sensei_call',
    pairedSoundLabel: 'Sensei Gong',
  },
  {
    id: 'temple_drums',
    title: 'Temple Drums',
    category: 'Ninja Dojo',
    image: require('../../../assets/alarm-wallpapers/wallpaper_temple_drums.png'),
    bgColor: '#2D0A14',
    pairedSoundId: 'taiko_war_drum',
    pairedSoundLabel: 'Dojo Taiko',
  },
  {
    id: 'cyber_tokyo',
    title: 'Cyber Tokyo Dawn',
    category: 'Loud & Tactical',
    image: require('../../../assets/alarm-wallpapers/wallpaper_cyber_tokyo.png'),
    bgColor: '#0F0A28',
    pairedSoundId: 'siren_rush',
    pairedSoundLabel: 'Hyper Wake Pulse',
  },
  {
    id: 'void_black',
    title: 'Obsidian Void',
    category: 'Simple',
    bgColor: '#070A11',
    pairedSoundId: 'digital_pulse',
    pairedSoundLabel: 'Tactical Pulse',
  },
  {
    id: 'emerald_dusk',
    title: 'Emerald Dusk',
    category: 'Simple',
    bgColor: '#0B291E',
    pairedSoundId: 'zen_bell',
    pairedSoundLabel: 'Zen Dojo Bell',
  },
  {
    id: 'crimson_dawn',
    title: 'Crimson Dawn',
    category: 'Simple',
    bgColor: '#3B0F1A',
    pairedSoundId: 'digital_pulse',
    pairedSoundLabel: 'Tactical Pulse',
  },
];

export function getAlarmWallpaper(id?: string): AlarmWallpaperItem {
  return ALARM_WALLPAPERS.find((w) => w.id === id) || ALARM_WALLPAPERS[0];
}
