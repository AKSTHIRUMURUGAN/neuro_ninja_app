import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { audioVaultEngine, type AudioVaultTrack } from './audio-vault-engine';

const SOUND_ASSETS: Record<string, any> = {
  'ambient_rain.wav': require('../../../assets/sounds/ambient_rain.wav'),
  'ambient_ocean.wav': require('../../../assets/sounds/ambient_ocean.wav'),
  'digital_pulse.wav': require('../../../assets/sounds/digital_pulse.wav'),
  'gentle_rise.wav': require('../../../assets/sounds/gentle_rise.wav'),
  'zen_bell.wav': require('../../../assets/sounds/zen_bell.wav'),
  'sensei_call.wav': require('../../../assets/sounds/sensei_call.wav'),
};

export interface FocusAudioSnapshot {
  isPlaying: boolean;
  activeTrack: AudioVaultTrack | null;
  volumeLevel: 1 | 2 | 3;
}

type Listener = (snap: FocusAudioSnapshot) => void;

class FocusAudioEngine {
  private player: AudioPlayer | null = null;
  private isPlaying = false;
  private activeTrack: AudioVaultTrack | null = null;
  private volumeLevel: 1 | 2 | 3 = 2;
  private listeners = new Set<Listener>();
  private initialized = false;

  private getVolumeScalar(): number {
    return this.volumeLevel === 1 ? 0.33 : this.volumeLevel === 2 ? 0.66 : 1.0;
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  getSnapshot(): FocusAudioSnapshot {
    return {
      isPlaying: this.isPlaying,
      activeTrack: this.activeTrack,
      volumeLevel: this.volumeLevel,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async ensureLoaded(): Promise<AudioVaultTrack | null> {
    if (this.initialized && this.activeTrack) return this.activeTrack;
    try {
      const all = await audioVaultEngine.getAllTracks();
      const activeId = await audioVaultEngine.getActiveTrackId();
      const current =
        all.find((t) => t.trackId === activeId) ||
        all.find((t) => t.isUnlocked) ||
        all[0] ||
        null;
      if (current && !this.activeTrack) {
        this.activeTrack = current;
      }
      this.initialized = true;
      this.emit();
      return this.activeTrack;
    } catch (err) {
      console.warn('[FocusAudioEngine] ensureLoaded warning:', err);
      return this.activeTrack;
    }
  }

  async play(trackOverride?: AudioVaultTrack): Promise<void> {
    const track = trackOverride || (await this.ensureLoaded());
    if (!track) return;
    this.activeTrack = track;

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      });

      if (this.player) {
        try {
          this.player.setActiveForLockScreen?.(false);
          this.player.pause();
          this.player.release();
        } catch {}
        this.player = null;
      }

      const asset = SOUND_ASSETS[track.assetKey] || SOUND_ASSETS['ambient_rain.wav'];
      const player = createAudioPlayer(asset);
      player.loop = true;
      player.volume = this.getVolumeScalar();
      try {
        player.setActiveForLockScreen?.(true, {
          title: track.title || 'Focus Soundscape',
          artist: 'NeuroNinja Focus',
        });
      } catch {}
      player.play();

      this.player = player;
      this.isPlaying = true;
      this.emit();
    } catch (err) {
      console.warn('[FocusAudioEngine] play warning:', err);
    }
  }

  pause(): void {
    if (this.player) {
      try {
        this.player.setActiveForLockScreen?.(false);
        this.player.pause();
      } catch (err) {
        console.warn('[FocusAudioEngine] pause warning:', err);
      }
    }
    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
    }
  }

  async togglePlay(): Promise<void> {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  async selectTrack(track: AudioVaultTrack): Promise<void> {
    this.activeTrack = track;
    void audioVaultEngine.setActiveTrackId(track.trackId);
    if (this.isPlaying) {
      await this.play(track);
    } else {
      this.emit();
    }
  }

  cycleVolume(): void {
    const nextLevel = (this.volumeLevel === 3 ? 1 : this.volumeLevel + 1) as 1 | 2 | 3;
    this.volumeLevel = nextLevel;
    if (this.player) {
      try {
        this.player.volume = this.getVolumeScalar();
      } catch {}
    }
    this.emit();
  }
}

export const focusAudioEngine = new FocusAudioEngine();
