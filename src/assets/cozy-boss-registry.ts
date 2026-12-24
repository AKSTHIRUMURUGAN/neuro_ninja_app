import type { ImageSourcePropType } from 'react-native';

export interface CozyBossAsset {
  id: string;
  name: string;
  isWeekly: boolean;
  element: 'focus' | 'discipline' | 'mind' | 'vitality';
  color: string;
  portrait: ImageSourcePropType;
  idle: ImageSourcePropType[];
  attack: ImageSourcePropType[];
  hit: ImageSourcePropType[];
  defeat: ImageSourcePropType[];
  allFrames: ImageSourcePropType[];
}

function makeBoss(
  id: string,
  name: string,
  isWeekly: boolean,
  element: CozyBossAsset['element'],
  color: string,
  frames: ImageSourcePropType[]
): CozyBossAsset {
  return {
    id,
    name,
    isWeekly,
    element,
    color,
    portrait: frames[0],
    idle: [frames[0], frames[1]],
    attack: [frames[2], frames[3]],
    hit: [frames[4], frames[5]],
    defeat: [frames[6], frames[7]],
    allFrames: frames,
  };
}

export const COZY_BOSS_LIST: CozyBossAsset[] = [
  makeBoss('scroll_slime', 'Scroll Slime', false, 'focus', '#6366F1', [
    require('../../assets/game/cozy-bosses/scroll_slime/frame_01.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_02.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_03.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_04.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_05.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_06.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_07.webp'),
    require('../../assets/game/cozy-bosses/scroll_slime/frame_08.webp'),
  ]),
  makeBoss('snooze_moth', 'Snooze Moth', false, 'discipline', '#A78BFA', [
    require('../../assets/game/cozy-bosses/snooze_moth/frame_01.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_02.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_03.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_04.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_05.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_06.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_07.webp'),
    require('../../assets/game/cozy-bosses/snooze_moth/frame_08.webp'),
  ]),
  makeBoss('snack_goblin', 'Snack Goblin', false, 'vitality', '#10B981', [
    require('../../assets/game/cozy-bosses/snack_goblin/frame_01.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_02.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_03.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_04.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_05.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_06.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_07.webp'),
    require('../../assets/game/cozy-bosses/snack_goblin/frame_08.webp'),
  ]),
  makeBoss('tab_gremlin', 'Tab Gremlin', false, 'focus', '#14B8A6', [
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_01.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_02.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_03.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_04.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_05.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_06.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_07.webp'),
    require('../../assets/game/cozy-bosses/tab_gremlin/frame_08.webp'),
  ]),
  makeBoss('worry_cloud', 'Worry Cloud', false, 'mind', '#38BDF8', [
    require('../../assets/game/cozy-bosses/worry_cloud/frame_01.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_02.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_03.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_04.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_05.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_06.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_07.webp'),
    require('../../assets/game/cozy-bosses/worry_cloud/frame_08.webp'),
  ]),
  makeBoss('delay_snail', 'Delay Snail', false, 'discipline', '#F59E0B', [
    require('../../assets/game/cozy-bosses/delay_snail/frame_01.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_02.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_03.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_04.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_05.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_06.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_07.webp'),
    require('../../assets/game/cozy-bosses/delay_snail/frame_08.webp'),
  ]),
  makeBoss('burnout_ember', 'Burnout Ember', false, 'vitality', '#FB7185', [
    require('../../assets/game/cozy-bosses/burnout_ember/frame_01.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_02.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_03.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_04.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_05.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_06.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_07.webp'),
    require('../../assets/game/cozy-bosses/burnout_ember/frame_08.webp'),
  ]),
  makeBoss('doomscroll_hydra', 'Doomscroll Hydra', true, 'focus', '#0EA5E9', [
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_01.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_02.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_03.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_04.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_05.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_06.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_07.webp'),
    require('../../assets/game/cozy-bosses/doomscroll_hydra/frame_08.webp'),
  ]),
  makeBoss('clockwork_golem', 'Clockwork Golem', true, 'discipline', '#D97706', [
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_01.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_02.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_03.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_04.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_05.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_06.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_07.webp'),
    require('../../assets/game/cozy-bosses/clockwork_golem/frame_08.webp'),
  ]),
  makeBoss('akuma_emperor', 'Akuma Emperor', true, 'mind', '#A855F7', [
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_01.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_02.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_03.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_04.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_05.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_06.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_07.webp'),
    require('../../assets/game/cozy-bosses/akuma_emperor/frame_08.webp'),
  ]),
];

const BY_ID = Object.fromEntries(COZY_BOSS_LIST.map((b) => [b.id, b])) as Record<string, CozyBossAsset>;

export function resolveCozyBoss(bossName: string, isWeekly = false): CozyBossAsset {
  const n = bossName.toLowerCase();
  if (n.includes('hydra')) return BY_ID.doomscroll_hydra;
  if (n.includes('golem') || n.includes('clockwork') || n.includes('gorgon')) return BY_ID.clockwork_golem;
  if (isWeekly || n.includes('akuma') || n.includes('emperor') || n.includes('colossus') || n.includes('devourer')) {
    return BY_ID.akuma_emperor;
  }
  if (n.includes('slime') || n.includes('scroll')) return BY_ID.scroll_slime;
  if (n.includes('moth') || n.includes('snooze') || n.includes('sloth') || n.includes('bed')) return BY_ID.snooze_moth;
  if (n.includes('goblin') || n.includes('snack') || n.includes('imp')) return BY_ID.snack_goblin;
  if (n.includes('gremlin') || n.includes('tab') || n.includes('siren') || n.includes('algorithm')) return BY_ID.tab_gremlin;
  if (n.includes('cloud') || n.includes('worry') || n.includes('shadow')) return BY_ID.worry_cloud;
  if (n.includes('snail') || n.includes('delay') || n.includes('chronos') || n.includes('time') || n.includes('procrastination')) {
    return BY_ID.delay_snail;
  }
  if (n.includes('ember') || n.includes('burnout')) return BY_ID.burnout_ember;
  return isWeekly ? BY_ID.akuma_emperor : BY_ID.scroll_slime;
}
