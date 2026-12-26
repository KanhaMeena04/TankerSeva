import { Platform, Vibration } from 'react-native';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TONE_ASSET = require('../../assets/TONE.mpeg');

interface WebAudioLike {
  loop: boolean;
  volume: number;
  currentTime: number;
  play: () => Promise<void>;
  pause: () => void;
}

let webAudio: WebAudioLike | null = null;
let isPlaying = false;
let nativePlayer: { loop: boolean; play: () => void; pause: () => void; remove?: () => void } | null =
  null;

function resolveWebAssetUrl(): string {
  if (typeof TONE_ASSET === 'string') return TONE_ASSET;
  if (TONE_ASSET && typeof TONE_ASSET === 'object' && 'uri' in TONE_ASSET) {
    return String((TONE_ASSET as { uri: string }).uri);
  }
  return '';
}

export async function startOrderRingLoop(): Promise<void> {
  if (isPlaying) return;
  isPlaying = true;

  // Continuous vibration pattern on native mobile devices
  if (Platform.OS !== 'web') {
    Vibration.vibrate([0, 700, 350, 700, 350], true);
  }

  try {
    if (Platform.OS === 'web') {
      const AudioCtor = (globalThis as { Audio?: new (src: string) => WebAudioLike }).Audio;
      const src = resolveWebAssetUrl();
      if (AudioCtor && src) {
        if (!webAudio) {
          webAudio = new AudioCtor(src);
        }
        webAudio.loop = true;
        webAudio.volume = 1;
        webAudio.currentTime = 0;
        await webAudio.play();
      }
      return;
    }

    // Native (iOS / Android) via expo-audio if available in build
    try {
      const expoAudio = await import('expo-audio');
      if (expoAudio.createAudioPlayer) {
        const player = expoAudio.createAudioPlayer(TONE_ASSET);
        player.loop = true;
        player.play();
        nativePlayer = player;
      }
    } catch {
      // If expo-audio native module isn't linked in the current client, vibration still runs.
    }
  } catch {
    // Autoplay or permission restrictions on browser should never crash the app.
  }
}

export function stopOrderRingLoop(): void {
  isPlaying = false;

  if (Platform.OS !== 'web') {
    Vibration.cancel();
  }

  try {
    if (webAudio) {
      webAudio.pause();
      webAudio.currentTime = 0;
    }
  } catch {
    // ignore
  }

  try {
    if (nativePlayer) {
      nativePlayer.pause();
      nativePlayer.remove?.();
      nativePlayer = null;
    }
  } catch {
    // ignore
  }
}

export function isOrderRingPlaying(): boolean {
  return isPlaying;
}
