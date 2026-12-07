import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertConfig } from '../types';
import {
  formatAlertMessage,
  getSortedVoices,
  markSpeechUnlocked,
  pickPreferredVoice,
  playAlertChime,
  setKeepAliveUtterance,
  unlockMobileAudioSync,
} from '../utils/audio';

export type SpeechHealth = 'idle' | 'ok' | 'blocked_or_silent' | 'unsupported';

interface UseVoiceAlertResult {
  voices: SpeechSynthesisVoice[];
  isSupported: boolean;
  isSpeaking: boolean;
  audioUnlocked: boolean;
  speechHealth: SpeechHealth;
  cooldownRemaining: number;
  lastSpokenText: string | null;
  unlockAudioOnGesture: () => void;
  triggerAlert: (peopleCount: number, force?: boolean) => Promise<string | null>;
  speakPreview: (customText?: string) => void;
  stopSpeaking: () => void;
}

export function useVoiceAlert(config: AlertConfig): UseVoiceAlertResult {
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getSortedVoices()
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [speechHealth, setSpeechHealth] = useState<SpeechHealth>(
    isSupported ? 'idle' : 'unsupported'
  );
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [lastSpokenText, setLastSpokenText] = useState<string | null>(null);

  const lastAlertTimestampRef = useRef<number>(0);
  const isBusyRef = useRef<boolean>(false);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (!isSupported) return;

    const refreshVoices = () => {
      setVoices(getSortedVoices());
    };

    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    const t1 = window.setTimeout(refreshVoices, 350);
    const t2 = window.setTimeout(refreshVoices, 1200);

    return () => {
      window.speechSynthesis.removeEventListener?.(
        'voiceschanged',
        refreshVoices
      );
      window.clearTimeout(t1);
      window.clearTimeout(t2);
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

  const unlockAudioOnGesture = useCallback(() => {
    unlockMobileAudioSync(true);
    setAudioUnlocked(true);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    activeUtteranceRef.current = null;
    setKeepAliveUtterance(null);
    isBusyRef.current = false;
    setIsSpeaking(false);
  }, [isSupported]);

  /**
   * Executes speech synthesis synchronously (crucial when called directly from a mobile tap!)
   * or after an optional chime for background auto-detections.
   */
  const dispatchSpeech = useCallback(
    (text: string, fromDirectUserGesture: boolean): Promise<void> => {
      return new Promise((resolve) => {
        if (!isSupported) {
          setSpeechHealth('unsupported');
          setLastSpokenText(text);
          void playAlertChime(configRef.current.volume).finally(() => {
            isBusyRef.current = false;
            setIsSpeaking(false);
            resolve();
          });
          return;
        }

        const runUtterance = () => {
          try {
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
              // Leaving utterance.voice unset lets Android/iOS default to the system pt-BR engine
              utterance.lang = 'pt-BR';
            }

            utterance.rate = configRef.current.rate;
            utterance.pitch = configRef.current.pitch;
            utterance.volume = configRef.current.volume;

            // Prevent Android Chrome / Safari garbage collection from cutting off speech
            activeUtteranceRef.current = utterance;
            setKeepAliveUtterance(utterance);

            let settled = false;
            let started = false;

            const finish = () => {
              if (settled) return;
              settled = true;
              window.clearTimeout(startWatchdog);
              window.clearTimeout(maxTimeout);
              isBusyRef.current = false;
              setIsSpeaking(false);
              resolve();
            };

            utterance.onstart = () => {
              started = true;
              markSpeechUnlocked();
              setAudioUnlocked(true);
              setSpeechHealth('ok');
              setIsSpeaking(true);
              setLastSpokenText(text);
            };

            utterance.onend = finish;
            utterance.onerror = (event) => {
              if (event.error !== 'interrupted' && event.error !== 'canceled') {
                setSpeechHealth('blocked_or_silent');
                // Play unmistakable chime fallback if TTS engine errored on mobile
                void playAlertChime(configRef.current.volume);
              }
              finish();
            };

            // Watchdog: if mobile WebView/browser silently ignores speechSynthesis.speak(),
            // notify user with clear troubleshooting guidance & play chime fallback
            const startWatchdog = window.setTimeout(() => {
              if (!started && !window.speechSynthesis.speaking) {
                setSpeechHealth('blocked_or_silent');
                if (!configRef.current.playChime) {
                  void playAlertChime(configRef.current.volume);
                }
              }
            }, 1800);

            const maxTimeout = window.setTimeout(
              finish,
              Math.max(9000, text.length * 150)
            );

            setIsSpeaking(true);
            setLastSpokenText(text);

            // Avoid calling cancel() unnecessarily (causes Android Chrome silent bug)
            window.speechSynthesis.speak(utterance);
            // Resume unsticks Chrome on Android when paused in background
            window.speechSynthesis.resume();
          } catch {
            setSpeechHealth('blocked_or_silent');
            isBusyRef.current = false;
            setIsSpeaking(false);
            resolve();
          }
        };

        // If something is already actively speaking, cancel it and give Android Chrome a 60ms breath
        const wasAlreadySpeaking =
          window.speechSynthesis.speaking || window.speechSynthesis.pending;

        if (fromDirectUserGesture) {
          // Unlock audio channel without priming empty speech (we're about to speak right now!)
          unlockMobileAudioSync(false);
          setAudioUnlocked(true);

          if (wasAlreadySpeaking) {
            window.speechSynthesis.cancel();
            window.setTimeout(() => {
              if (configRef.current.playChime) {
                void playAlertChime(configRef.current.volume * 0.65);
              }
              runUtterance();
            }, 60);
          } else {
            // CRITICAL FOR iOS/ANDROID: call speak() synchronously inside the tap gesture!
            if (configRef.current.playChime) {
              void playAlertChime(configRef.current.volume * 0.65);
            }
            runUtterance();
          }
          return;
        }

        // Automatic detection alert (already unlocked when user tapped "Ativar Câmera")
        if (wasAlreadySpeaking) {
          window.speechSynthesis.cancel();
        }

        if (configRef.current.playChime) {
          void playAlertChime(configRef.current.volume).then(() => {
            runUtterance();
          });
        } else if (wasAlreadySpeaking) {
          window.setTimeout(runUtterance, 60);
        } else {
          runUtterance();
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

      if (
        !force &&
        (isBusyRef.current || elapsedMs < cfg.cooldownSeconds * 1000)
      ) {
        return null;
      }

      isBusyRef.current = true;
      lastAlertTimestampRef.current = now;
      setCooldownRemaining(cfg.cooldownSeconds);

      const formatted = formatAlertMessage(
        cfg.message,
        Math.max(1, peopleCount)
      );
      await dispatchSpeech(formatted, force);
      return formatted;
    },
    [dispatchSpeech]
  );

  const speakPreview = useCallback(
    (customText?: string) => {
      isBusyRef.current = true;
      const sourceText = customText ?? configRef.current.message;
      const formatted = formatAlertMessage(sourceText, 1);
      // Synchronous dispatch so iOS Safari & Android Chrome never block voice preview
      void dispatchSpeech(formatted, true);
    },
    [dispatchSpeech]
  );

  useEffect(() => {
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
      setKeepAliveUtterance(null);
    };
  }, [isSupported]);

  return {
    voices,
    isSupported,
    isSpeaking,
    audioUnlocked,
    speechHealth,
    cooldownRemaining,
    lastSpokenText,
    unlockAudioOnGesture,
    triggerAlert,
    speakPreview,
    stopSpeaking,
  };
}
