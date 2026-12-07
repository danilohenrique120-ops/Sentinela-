import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, History, SlidersHorizontal, Video, Volume2 } from 'lucide-react';
import {
  AlertConfig,
  DEFAULT_CONFIG,
  DEFAULT_PRESETS,
  DetectedPerson,
  DetectionEvent,
  MessagePreset,
  MobileSection,
} from './types';
import { useVoiceAlert } from './hooks/useVoiceAlert';
import { usePersonDetector } from './hooks/usePersonDetector';
import { CameraViewport } from './components/CameraViewport';
import { ControlPanel } from './components/ControlPanel';
import { EventHistory } from './components/EventHistory';

const CONFIG_STORAGE_KEY = 'sentinela_alert_config_v1';
const PRESETS_STORAGE_KEY = 'sentinela_message_presets_v1';
const EVENTS_STORAGE_KEY = 'sentinela_detection_events_v1';

function loadStoredConfig(): AlertConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AlertConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadStoredPresets(): MessagePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return DEFAULT_PRESETS;
    const parsed = JSON.parse(raw) as MessagePreset[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PRESETS;
    return parsed;
  } catch {
    return DEFAULT_PRESETS;
  }
}

function loadStoredEvents(): DetectionEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DetectionEvent[];
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [config, setConfig] = useState<AlertConfig>(loadStoredConfig);
  const [presets, setPresets] = useState<MessagePreset[]>(loadStoredPresets);
  const [events, setEvents] = useState<DetectionEvent[]>(loadStoredEvents);
  const [mobileSection, setMobileSection] = useState<MobileSection>('monitor');
  const [simulatedFlash, setSimulatedFlash] = useState(false);

  // Persist user settings locally
  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    } catch {
      // Ignore storage quota errors
    }
  }, [presets]);

  useEffect(() => {
    try {
      localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events.slice(0, 50)));
    } catch {
      // Ignore storage quota errors
    }
  }, [events]);

  const {
    voices,
    isSupported: isSpeechSupported,
    isSpeaking,
    speechHealth,
    cooldownRemaining,
    lastSpokenText,
    unlockAudioOnGesture,
    triggerAlert,
    speakPreview,
    stopSpeaking,
  } = useVoiceAlert(config);

  const recordEvent = useCallback(
    (peopleCount: number, maxConfidence: number, spokenMessage: string, simulated = false) => {
      const nextEvent: DetectionEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        peopleCount,
        maxConfidence,
        spokenMessage,
        simulated,
      };
      setEvents((prev) => [nextEvent, ...prev].slice(0, 50));
    },
    []
  );

  const handlePeopleDetected = useCallback(
    (people: DetectedPerson[]) => {
      if (people.length === 0) return;
      const maxConf = people.reduce((acc, p) => Math.max(acc, p.score), 0);
      void triggerAlert(people.length, false).then((spoken) => {
        if (spoken) {
          recordEvent(people.length, maxConf, spoken, false);
        }
      });
    },
    [recordEvent, triggerAlert]
  );

  const {
    isCameraActive,
    isStartingCamera,
    modelStatus,
    errorMessage,
    detections,
    videoDevices,
    selectedDeviceId,
    inferenceMs,
    startCamera,
    stopCamera,
    toggleFacingMode,
    selectDevice,
  } = usePersonDetector({
    videoRef,
    confidenceThreshold: config.confidenceThreshold,
    facingMode: config.facingMode,
    keepScreenAwake: config.keepScreenAwake,
    onPeopleDetected: handlePeopleDetected,
  });

  const handleUpdateConfig = useCallback((patch: Partial<AlertConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetConfig = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
  }, []);

  const handleAddPreset = useCallback((label: string, text: string) => {
    const newPreset: MessagePreset = {
      id: `custom-${Date.now()}`,
      label,
      text,
      isCustom: true,
    };
    setPresets((prev) => [...prev, newPreset]);
  }, []);

  const handleDeletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleStartCamera = useCallback(() => {
    // CRITICAL: unlock speech synthesis & media audio SYNCHRONOUSLY inside the tap handler
    unlockAudioOnGesture();
    void startCamera();
  }, [startCamera, unlockAudioOnGesture]);

  const handleFlipCamera = useCallback(async () => {
    unlockAudioOnGesture();
    const nextFacing = await toggleFacingMode();
    handleUpdateConfig({ facingMode: nextFacing });
  }, [handleUpdateConfig, toggleFacingMode, unlockAudioOnGesture]);

  const handleSimulateDetection = useCallback(() => {
    setSimulatedFlash(true);
    window.setTimeout(() => setSimulatedFlash(false), 2800);
    // CRITICAL: dispatch speech synchronously inside the tap gesture (no await before it)
    void triggerAlert(Math.max(1, config.minPeopleCount), true).then((spoken) => {
      if (spoken) {
        recordEvent(Math.max(1, config.minPeopleCount), 0.96, spoken, true);
      }
    });
  }, [config.minPeopleCount, recordEvent, triggerAlert]);

  const handleNavClick = (section: MobileSection) => {
    setMobileSection(section);
    if (window.innerWidth >= 1024) {
      const targetId =
        section === 'monitor'
          ? 'secao-monitor'
          : section === 'painel'
          ? 'secao-painel'
          : 'historico';
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F1F5F9] flex flex-col">
      {/* Top Bar: Strict 3-zone contract */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-white/[0.08] bg-[#090B0E]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#secao-monitor"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('monitor');
            }}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Sentinela
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
          >
            <button
              type="button"
              onClick={() => handleNavClick('monitor')}
              className={`hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mobileSection === 'monitor' ? 'text-slate-100' : ''
              }`}
            >
              Monitor
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('painel')}
              className={`hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mobileSection === 'painel' ? 'text-slate-100' : ''
              }`}
            >
              Painel de Voz
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('historico')}
              className={`hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mobileSection === 'historico' ? 'text-slate-100' : ''
              }`}
            >
              Histórico
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {isCameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-red-400/35 bg-red-500/15 text-red-200 hover:bg-red-500/25 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CameraOff className="w-4 h-4 shrink-0" />
                <span>Encerrar Câmera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartCamera}
                disabled={isStartingCamera}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-400 text-slate-950 hover:bg-sky-300 disabled:opacity-50 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>{isStartingCamera ? 'Iniciando...' : 'Ativar Câmera'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 lg:pb-12">
        {(speechHealth === 'blocked_or_silent' || speechHealth === 'unsupported') && (
          <div
            role="status"
            className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-100"
          >
            <div className="space-y-0.5 text-xs sm:text-sm">
              <p className="font-medium text-amber-200">
                Áudio de voz bloqueado ou sem resposta neste navegador
              </p>
              <p className="text-amber-100/80 leading-relaxed">
                Verifique o volume de mídia e o modo silencioso do celular. Se abriu pelo WhatsApp ou Instagram, toque nos três pontinhos e selecione Abrir no Chrome ou Safari.
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakPreview()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-semibold text-xs hover:bg-amber-300 transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              Testar áudio
            </button>
          </div>
        )}

        {/* Desktop 2-column split (12 cols) | Mobile switches sections without unmounting camera */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Optical Monitor */}
          <div
            id="secao-monitor"
            className={`lg:col-span-7 flex flex-col gap-5 ${
              mobileSection === 'monitor' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <CameraViewport
              videoRef={videoRef}
              isCameraActive={isCameraActive}
              isStartingCamera={isStartingCamera}
              modelStatus={modelStatus}
              errorMessage={errorMessage}
              detections={detections}
              config={config}
              isSpeaking={isSpeaking}
              lastSpokenText={lastSpokenText}
              cooldownRemaining={cooldownRemaining}
              inferenceMs={inferenceMs}
              simulatedFlash={simulatedFlash}
              onStartCamera={handleStartCamera}
              onStopCamera={stopCamera}
              onFlipCamera={handleFlipCamera}
              onToggleAudioEnabled={() =>
                handleUpdateConfig({ enabled: !config.enabled })
              }
              onTestVoice={() => void speakPreview()}
              onStopVoice={stopSpeaking}
              onSimulateDetection={() => void handleSimulateDetection()}
            />

            {/* Clean unboxed summary strip with hairline dividers */}
            <div className="grid grid-cols-3 divide-x divide-white/[0.08] border border-white/[0.08] bg-[#11151B] rounded-2xl">
              <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs text-slate-400">Alertas registrados</p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-medium tabular-nums text-slate-100">
                  {events.length}
                </p>
              </div>
              <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs text-slate-400">Confiança mínima</p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-medium tabular-nums text-slate-100">
                  {Math.round(config.confidenceThreshold * 100)}%
                </p>
              </div>
              <div className="px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-xs text-slate-400">Intervalo de voz</p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-medium tabular-nums text-slate-100">
                  {config.cooldownSeconds}s
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Voice & Detection Control Panel */}
          <div
            id="secao-painel"
            className={`lg:col-span-5 ${
              mobileSection === 'painel' ? 'block' : 'hidden lg:block'
            }`}
          >
            <ControlPanel
              config={config}
              presets={presets}
              voices={voices}
              videoDevices={videoDevices}
              selectedDeviceId={selectedDeviceId}
              isSpeaking={isSpeaking}
              isSpeechSupported={isSpeechSupported}
              onUpdateConfig={handleUpdateConfig}
              onResetConfig={handleResetConfig}
              onAddPreset={handleAddPreset}
              onDeletePreset={handleDeletePreset}
              onSelectDevice={(id) => void selectDevice(id)}
              onTestVoice={() => void speakPreview()}
              onStopVoice={stopSpeaking}
            />
          </div>
        </div>

        {/* Full-Width Event History Log */}
        <div
          className={`mt-6 ${
            mobileSection === 'historico' ? 'block' : 'hidden lg:block'
          }`}
        >
          <EventHistory
            events={events}
            onClearHistory={() => setEvents([])}
          />
        </div>
      </main>

      {/* Mobile & Tablet Portrait Bottom Navigation Bar (compact 56px, thumb-zone ergonomic) */}
      <nav
        aria-label="Navegação móvel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#090B0E]/95 backdrop-blur-md border-t border-white/[0.08]"
      >
        <div className="grid grid-cols-3 h-full">
          <button
            type="button"
            onClick={() => setMobileSection('monitor')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              mobileSection === 'monitor'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Video className="w-5 h-5" />
            <span>Monitor</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileSection('painel')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              mobileSection === 'painel'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span>Painel</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileSection('historico')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              mobileSection === 'historico'
                ? 'text-sky-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-5 h-5" />
            <span>Histórico</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
