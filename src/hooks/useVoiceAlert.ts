import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertConfig } from '../types';
import {
  formatAlertMessage,
  getSortedVoices,
  pickPreferredVoice,
  playAlertChime,
  unlockAudio,
} from '../utils/audio';

interface UseVoiceAlertResult {
  voices: SpeechSynthesisVoice[];
  isSupported: boolean;
  isSpeaking: boolean;
  cooldownRemaining: number;
  lastSpokenText: string | null;
  triggerAlert: (peopleCount: number, force?: boolean) => Promise<string | null>;
  speakPreview: (customText?: string) => Promise<void>;
  stopSpeaking: () => void;
}

export function useVoiceAlert(config: AlertConfig): UseVoiceAlertResult {
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getSortedVoices()
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [lastSpokenText, setLastSpokenText] = useState<string | null>(null);

  const lastAlertTimestampRef = useRef<number>(0);
  const isBusyRef = useRef<boolean>(false);
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (!isSupported) return;

    const refreshVoices = () => {
      setVoices(getSortedVoices());
    };

    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    // Fallback for browsers that populate voices asynchronously without firing event reliably
    const timeoutId = window.setTimeout(refreshVoices, 400);

    return () => {
      window.speechSynthesis.removeEventListener?.(
        'voiceschanged',
        refreshVoices
      );
      window.clearTimeout(timeoutId);
    };
  }, [isSupported]);

  // Countdown ticker for visual cooldown feedback
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (lastAlertTimestampRef.current === 0) {
        setCooldownRemaining(0);
        return;
      }
      const elapsedSec = (Date.now() - lastAlertTimestampRef.current) / 1000;
      const remaining = Math.max(
        0,
        Math.ceil(configRef.current.cooldownSeconds - elapsedSec)
      );
      setCooldownRemaining(remaining);
    }, 250);

    return () => window.clearInterval(interval);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    isBusyRef.current = false;
    setIsSpeaking(false);
  }, [isSupported]);

  const speakMessage = useCallback(
    async (text: string): Promise<void> => {
      await unlockAudio();

      if (configRef.current.playChime) {
        await playAlertChime(configRef.current.volume);
      }

      if (!isSupported) {
        setLastSpokenText(text);
        return;
      }

      return new Promise((resolve) => {
        try {
          window.speechSynthesis.cancel();

          const utterance = new SpeechSynthesisUtterance(text);
          const availableVoices = getSortedVoices();
          const chosenVoice = pickPreferredVoice(
            availableVoices,
            configRef.current.voiceURI
          );

          if (chosenVoice) {
            utterance.voice = chosenVoice;
            utterance.lang = chosenVoice.lang;
          } else {
            utterance.lang = 'pt-BR';
          }

          utterance.rate = configRef.current.rate;
          utterance.pitch = configRef.current.pitch;
          utterance.volume = configRef.current.volume;

          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            isBusyRef.current = false;
            setIsSpeaking(false);
            resolve();
          };

          utterance.onstart = () => {
            setIsSpeaking(true);
            setLastSpokenText(text);
          };
          utterance.onend = finish;
          utterance.onerror = finish;

          setIsSpeaking(true);
          setLastSpokenText(text);
          window.speechSynthesis.speak(utterance);

          // Safety fallback timeout in case mobile browser misses onend event
          window.setTimeout(finish, Math.max(8000, text.length * 140));
        } catch {
          isBusyRef.current = false;
          setIsSpeaking(false);
          resolve();
        }
      });
    },
    [isSupported]
  );

  const triggerAlert = useCallback(
    async (peopleCount: number, force = false): Promise<string | null> => {
      const cfg = configRef.current;
      if (!force && !cfg.enabled) return null;
      if (!force && peopleCount < cfg.minPeopleCount) return null;

      const now = Date.now();
      const elapsedMs = now - lastAlertTimestampRef.current;

      if (!force && (isBusyRef.current || elapsedMs < cfg.cooldownSeconds * 1000)) {
        return null;
      }

      isBusyRef.current = true;
      lastAlertTimestampRef.current = now;
      setCooldownRemaining(cfg.cooldownSeconds);

      const formatted = formatAlertMessage(cfg.message, Math.max(1, peopleCount));
      await speakMessage(formatted);
      return formatted;
    },
    [speakMessage]
  );

  const speakPreview = useCallback(
    async (customText?: string) => {
      isBusyRef.current = true;
      const sourceText = customText ?? configRef.current.message;
      const formatted = formatAlertMessage(sourceText, 1);
      await speakMessage(formatted);
    },
    [speakMessage]
  );

  useEffect(() => {
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  return {
    voices,
    isSupported,
    isSpeaking,
    cooldownRemaining,
    lastSpokenText,
    triggerAlert,
    speakPreview,
    stopSpeaking,
  };
}
