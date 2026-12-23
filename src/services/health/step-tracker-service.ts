import { Platform } from 'react-native';
import { Accelerometer, Pedometer } from 'expo-sensors';
import { getDailySteps, saveDailySteps } from './vitals-service';

export type StepTrackerMode = 'pedometer' | 'accelerometer' | 'denied' | 'off';

export interface StepTrackerStartResult {
  mode: StepTrackerMode;
  stop: () => void;
  statusText: string;
}

/**
 * 2-tier offline step counter that NEVER calls iOS-only getStepCountAsync() on Android:
 *  - Tier 1: Hardware Pedometer.watchStepCount() (battery-free, accurate)
 *  - Tier 2: 3-axis Accelerometer peak-detection fallback (works on every phone)
 */
export async function startLiveStepTracker(
  onStepDelta: (delta: number, source: 'pedometer' | 'accelerometer') => void
): Promise<StepTrackerStartResult> {
  if (Platform.OS === 'web') {
    return {
      mode: 'off',
      stop: () => {},
      statusText: 'Step counting is not available on web',
    };
  }

  // Tier 1: Hardware Step Counter (watchStepCount works on BOTH Android & iOS)
  let pedAvail = false;
  try {
    pedAvail = await Pedometer.isAvailableAsync();
  } catch {
    pedAvail = false;
  }

  if (pedAvail) {
    let granted = false;
    try {
      const perm = await Pedometer.requestPermissionsAsync();
      granted = Boolean(perm?.granted);
    } catch {
      granted = false;
    }

    if (!granted) {
      return {
        mode: 'denied',
        stop: () => {},
        statusText: 'Allow Physical Activity permission to count steps automatically',
      };
    }

    try {
      let lastCount = 0;
      const sub = Pedometer.watchStepCount((result) => {
        const next = Math.max(0, Math.round(result?.steps || 0));
        const delta = Math.max(0, next - lastCount);
        lastCount = next;
        if (delta > 0) onStepDelta(delta, 'pedometer');
      });

      return {
        mode: 'pedometer',
        statusText: 'Hardware Step Sensor Active • Walk with phone in pocket or hand',
        stop: () => {
          try {
            sub.remove();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // fall through cleanly to Accelerometer fallback
    }
  }

  // Tier 2: Accelerometer Peak-Detection Fallback (works on every smartphone)
  try {
    const accAvail = await Accelerometer.isAvailableAsync();
    if (!accAvail) {
      return {
        mode: 'off',
        stop: () => {},
        statusText: 'No motion sensor found — use quick-add below',
      };
    }

    Accelerometer.setUpdateInterval(100);
    let armed = true; // true after magnitude dips below valley threshold
    let lastStepMs = 0;
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const mag = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();
      if (mag < 0.96) {
        armed = true;
      } else if (armed && mag > 1.18 && now - lastStepMs > 320) {
        armed = false;
        lastStepMs = now;
        onStepDelta(1, 'accelerometer');
      }
    });

    return {
      mode: 'accelerometer',
      statusText: 'Motion Sensor (Accelerometer) Active • Counting walking steps',
      stop: () => {
        try {
          sub.remove();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return {
      mode: 'off',
      stop: () => {},
      statusText: 'Motion sensor busy — tap to retry or quick-add below',
    };
  }
}

export async function addTrackedSteps(
  delta: number,
  goalSteps: number,
  source: 'pedometer' | 'accelerometer'
): Promise<number> {
  const cur = await getDailySteps();
  const next = cur.steps + Math.max(0, delta);
  const today = new Date();
  const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  await saveDailySteps(next, goalSteps || cur.goalSteps, undefined, dateStr, source);
  return next;
}
