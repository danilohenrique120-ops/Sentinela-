let sharedAudioContext: AudioContext | null = null;
let sharedChimeAudio: HTMLAudioElement | null = null;
let chimeObjectUrl: string | null = null;
let silentObjectUrl: string | null = null;
let speechUnlocked = false;
let keepAliveUtteranceRef: SpeechSynthesisUtterance | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

/**
 * Generates a compact PCM WAV Blob URL in memory.
 * Playing through HTMLAudioElement uses the device Media channel on iOS/Android
 * (unlike Web Audio API, which iOS mutes when the physical Silent switch is on).
 */
function encodeMonoWav(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function getChimeUrl(): string {
  if (chimeObjectUrl) return chimeObjectUrl;
  const sampleRate = 22050;
  const durationSec = 0.34;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let value = 0;

    // First crisp tone (660 Hz, 0.00s - 0.14s)
    if (t < 0.14) {
      const env = Math.min(1, t / 0.015) * Math.exp(-t * 16);
      value += Math.sin(2 * Math.PI * 660 * t) * env * 0.45;
    }

    // Second harmonic tone (880 Hz, 0.11s - 0.34s)
    if (t >= 0.11) {
      const lt = t - 0.11;
      const env = Math.min(1, lt / 0.015) * Math.exp(-lt * 11);
      value += Math.sin(2 * Math.PI * 880 * lt) * env * 0.5;
    }

    samples[i] = value;
  }

  chimeObjectUrl = encodeMonoWav(samples, sampleRate);
  return chimeObjectUrl;
}

function getSilentWavUrl(): string {
  if (silentObjectUrl) return silentObjectUrl;
  const samples = new Float32Array(256); // ~11ms of silence
  silentObjectUrl = encodeMonoWav(samples, 22050);
  return silentObjectUrl;
}

function getChimeAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedChimeAudio) {
    sharedChimeAudio = new Audio();
    sharedChimeAudio.preload = 'auto';
    sharedChimeAudio.setAttribute('playsinline', 'true');
  }
  return sharedChimeAudio;
}

/**
 * MUST be called SYNCHRONOUSLY inside a user click/tap handler on mobile devices.
 * Unlocks HTMLAudioElement (Media channel on iOS/Android), AudioContext, and
 * SpeechSynthesis so subsequent automatic detections can emit voice without being blocked.
 */
export function unlockMobileAudioSync(primeSpeech = true): void {
  if (typeof window === 'undefined') return;

  // 1. Unlock Web Audio API synchronously
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore audio context buffer errors
    }
  }

  // 2. Unlock HTMLAudioElement on the Media channel (critical for iOS Safari)
  const audioEl = getChimeAudioElement();
  if (audioEl) {
    try {
      audioEl.src = getSilentWavUrl();
      audioEl.volume = 0.01;
      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            audioEl.pause();
            audioEl.currentTime = 0;
          })
          .catch(() => {});
      }
    } catch {
      // Ignore play unlock errors
    }
  }

  // 3. Prime SpeechSynthesis synchronously inside user gesture (critical for iOS & Android)
  if (primeSpeech && !speechUnlocked && 'speechSynthesis' in window) {
    try {
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        const primer = new SpeechSynthesisUtterance(' ');
        primer.lang = 'pt-BR';
        primer.volume = 0;
        primer.rate = 2;
        keepAliveUtteranceRef = primer;
        primer.onend = () => {
          speechUnlocked = true;
        };
        primer.onerror = () => {
          speechUnlocked = true;
        };
        window.speechSynthesis.speak(primer);
        window.speechSynthesis.resume();
        speechUnlocked = true;
      }
    } catch {
      // Ignore primer errors
    }
  }
}

export function isSpeechUnlocked(): boolean {
  return speechUnlocked;
}

export function markSpeechUnlocked(): void {
  speechUnlocked = true;
}

/**
 * Plays the futuristic dual-tone chime via HTMLAudioElement (with Web Audio fallback).
 */
export function playAlertChime(volume = 0.8): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || volume <= 0) {
      resolve();
      return;
    }

    const audioEl = getChimeAudioElement();
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.src = getChimeUrl();
        audioEl.currentTime = 0;
        audioEl.volume = Math.max(0.05, Math.min(1, volume));

        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          resolve();
        };

        audioEl.onended = done;
        audioEl.onerror = done;

        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            playWebAudioFallbackChime(volume).then(done);
          });
        }

        window.setTimeout(done, 400);
        return;
      } catch {
        // Fall through to Web Audio fallback
      }
    }

    playWebAudioFallbackChime(volume).then(resolve);
  });
}

function playWebAudioFallbackChime(volume: number): Promise<void> {
  return new Promise((resolve) => {
    const ctx = getAudioContext();
    if (!ctx || volume <= 0) {
      resolve();
      return;
    }

    const run = async () => {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          resolve();
          return;
        }
      }

      const now = ctx.currentTime;
      const gainLevel = Math.max(0.05, Math.min(0.35, volume * 0.28));

      const playTone = (freq: number, startOffset: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);

        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(gainLevel, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      playTone(660, 0, 0.14);
      playTone(880, 0.11, 0.22);

      window.setTimeout(resolve, 350);
    };

    void run();
  });
}

export function formatAlertMessage(template: string, peopleCount: number): string {
  const cleanTemplate =
    template.trim() || 'Atenção! Presença humana detectada na área monitorada.';
  const now = new Date();
  const timeStr = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const countLabel = peopleCount === 1 ? '1 pessoa' : `${peopleCount} pessoas`;

  return cleanTemplate
    .replace(/\{quantidade\}/gi, countLabel)
    .replace(/\{hora\}/gi, timeStr);
}

export function getSortedVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const voices = window.speechSynthesis.getVoices();
  return [...voices].sort((a, b) => {
    const aPtBr = a.lang.toLowerCase().startsWith('pt-br')
      ? 2
      : a.lang.toLowerCase().startsWith('pt')
      ? 1
      : 0;
    const bPtBr = b.lang.toLowerCase().startsWith('pt-br')
      ? 2
      : b.lang.toLowerCase().startsWith('pt')
      ? 1
      : 0;
    if (aPtBr !== bPtBr) return bPtBr - aPtBr;
    return a.name.localeCompare(b.name);
  });
}

export function pickPreferredVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const match = voices.find((v) => v.voiceURI === preferredURI);
    if (match) return match;
  }
  const ptBr = voices.find((v) => v.lang.toLowerCase() === 'pt-br');
  if (ptBr) return ptBr;
  const anyPt = voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
  if (anyPt) return anyPt;
  return null;
}

export function clearKeepAliveUtterance(): void {
  keepAliveUtteranceRef = null;
}

export function setKeepAliveUtterance(u: SpeechSynthesisUtterance | null): void {
  keepAliveUtteranceRef = u;
}

export function getKeepAliveUtterance(): SpeechSynthesisUtterance | null {
  return keepAliveUtteranceRef;
}
