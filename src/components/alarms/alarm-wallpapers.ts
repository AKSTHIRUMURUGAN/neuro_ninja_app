export interface AlarmWallpaperItem {
  id: string;
  title: string;
  category: 'Calm Morning' | 'Ninja Dojo' | 'Simple';
  image?: any;
  bgColor: string;
}

export const ALARM_WALLPAPERS: AlarmWallpaperItem[] = [
  {
    id: 'morning_forest',
    title: 'Morning Birds',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_morning_forest.png'),
    bgColor: '#0F2E1E',
  },
  {
    id: 'sunrise_ocean',
    title: 'Sunrise',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_sunrise_ocean.png'),
    bgColor: '#2B1810',
  },
  {
    id: 'sakura_path',
    title: 'Cherry Blossom',
    category: 'Calm Morning',
    image: require('../../../assets/alarm-wallpapers/wallpaper_sakura_path.png'),
    bgColor: '#1E293B',
  },
  {
    id: 'ninja_dawn',
    title: 'Kage Wake-Up',
    category: 'Ninja Dojo',
    image: require('../../../assets/alarm-wallpapers/wallpaper_ninja_dawn.png'),
    bgColor: '#3B1D5A',
  },
  {
    id: 'void_black',
    title: 'Obsidian Void',
    category: 'Simple',
    bgColor: '#070A11',
  },
  {
    id: 'emerald_dusk',
    title: 'Emerald Dusk',
    category: 'Simple',
    bgColor: '#0B291E',
  },
  {
    id: 'crimson_dawn',
    title: 'Crimson Dawn',
    category: 'Simple',
    bgColor: '#3B0F1A',
  },
];

export function getAlarmWallpaper(id?: string): AlarmWallpaperItem {
  return ALARM_WALLPAPERS.find((w) => w.id === id) || ALARM_WALLPAPERS[0];
}
