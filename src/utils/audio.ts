let sharedAudioContext: AudioContext | null = null;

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

export async function unlockAudio(): Promise<void> {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore autoplay errors until user interacts
    }
  }
}

export function playAlertChime(volume = 0.8): Promise<void> {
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
      const gainLevel = Math.max(0.05, Math.min(0.32, volume * 0.25));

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

      // Clean futuristic ascending dual-tone signal
      playTone(660, 0, 0.14);
      playTone(880, 0.12, 0.22);

      window.setTimeout(resolve, 340);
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
  const countLabel =
    peopleCount === 1 ? '1 pessoa' : `${peopleCount} pessoas`;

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
    const aPtBr = a.lang.toLowerCase().startsWith('pt-br') ? 2 : a.lang.toLowerCase().startsWith('pt') ? 1 : 0;
    const bPtBr = b.lang.toLowerCase().startsWith('pt-br') ? 2 : b.lang.toLowerCase().startsWith('pt') ? 1 : 0;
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
  return voices[0];
}
