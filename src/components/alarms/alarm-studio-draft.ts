export interface AlarmStudioSelection {
  wallpaperId: string;
  soundId: string;
  volumePercent: number;
  gentleWakeSeconds: number;
}

type Listener = (next: AlarmStudioSelection) => void;

let currentSelection: AlarmStudioSelection = {
  wallpaperId: 'morning_forest',
  soundId: 'morning_birds',
  volumePercent: 85,
  gentleWakeSeconds: 30,
};

const listeners = new Set<Listener>();

export function getAlarmStudioSelection(): AlarmStudioSelection {
  return currentSelection;
}

export function setAlarmStudioSelection(patch: Partial<AlarmStudioSelection>): void {
  currentSelection = { ...currentSelection, ...patch };
  listeners.forEach((fn) => fn(currentSelection));
}

export function subscribeAlarmStudioSelection(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
