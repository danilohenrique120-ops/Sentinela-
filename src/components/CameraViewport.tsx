import React, { RefObject, useEffect, useRef } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  RefreshCw,
  Square,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlertConfig, DetectedPerson } from '../types';
import { ModelStatus } from '../hooks/usePersonDetector';

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  isCameraActive: boolean;
  isStartingCamera: boolean;
  modelStatus: ModelStatus;
  errorMessage: string | null;
  detections: DetectedPerson[];
  config: AlertConfig;
  isSpeaking: boolean;
  lastSpokenText: string | null;
  cooldownRemaining: number;
  inferenceMs: number;
  simulatedFlash: boolean;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onFlipCamera: () => void;
  onToggleAudioEnabled: () => void;
  onTestVoice: () => void;
  onStopVoice: () => void;
  onSimulateDetection: () => void;
}

export const CameraViewport: React.FC<CameraViewportProps> = ({
  videoRef,
  isCameraActive,
  isStartingCamera,
  modelStatus,
  errorMessage,
  detections,
  config,
  isSpeaking,
  lastSpokenText,
  cooldownRemaining,
  inferenceMs,
  simulatedFlash,
  onStartCamera,
  onStopCamera,
  onFlipCamera,
  onToggleAudioEnabled,
  onTestVoice,
  onStopVoice,
  onSimulateDetection,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Draw pixel-accurate futuristic targeting brackets synced with object-cover video
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const video = videoRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!isCameraActive || !video || video.videoWidth === 0 || detections.length === 0) {
      return;
    }

    const videoW = video.videoWidth;
    const videoH = video.videoHeight;
    const scale = Math.max(width / videoW, height / videoH);
    const renderedW = videoW * scale;
    const renderedH = videoH * scale;
    const offsetX = (width - renderedW) / 2;
    const offsetY = (height - renderedH) / 2;

    const shouldMirror = config.mirrorVideo || config.facingMode === 'user';

    detections.forEach((person, index) => {
      const [bx, by, bw, bh] = person.bbox;
      const rawX = bx * scale + offsetX;
      const y = by * scale + offsetY;
      const w = bw * scale;
      const h = bh * scale;
      const x = shouldMirror ? width - (rawX + w) : rawX;

      const cornerLen = Math.max(14, Math.min(28, Math.min(w, h) * 0.22));
      const isAlerting = detections.length >= config.minPeopleCount;
      const strokeColor = isAlerting ? '#F59E0B' : '#38BDF8';
      const fillTint = isAlerting ? 'rgba(245, 158, 11, 0.08)' : 'rgba(56, 189, 248, 0.07)';

      // Subtle translucent target zone
      ctx.fillStyle = fillTint;
      ctx.fillRect(x, y, w, h);

      // Precision L-corner optical brackets
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.25;
      ctx.lineCap = 'square';
      ctx.beginPath();

      // Top-left
      ctx.moveTo(x, y + cornerLen);
      ctx.lineTo(x, y);
      ctx.lineTo(x + cornerLen, y);

      // Top-right
      ctx.moveTo(x + w - cornerLen, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + cornerLen);

      // Bottom-right
      ctx.moveTo(x + w, y + h - cornerLen);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - cornerLen, y + h);

      // Bottom-left
      ctx.moveTo(x + cornerLen, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - cornerLen);
      ctx.stroke();

      // Clean high-contrast label above bounding box
      const confidence = Math.round(person.score * 100);
      const label = `Pessoa ${index + 1} · ${confidence}%`;
      ctx.font = '500 12px "JetBrains Mono", monospace';
      const textWidth = ctx.measureText(label).width;
      const padX = 8;
      const labelH = 22;
      const labelY = Math.max(8, y - labelH - 6);
      const labelX = Math.max(8, Math.min(width - textWidth - padX * 2 - 8, x));

      ctx.fillStyle = 'rgba(9, 11, 14, 0.86)';
      ctx.fillRect(labelX, labelY, textWidth + padX * 2, labelH);

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(labelX, labelY, textWidth + padX * 2, labelH);

      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(label, labelX + padX, labelY + 15);
    });
  }, [detections, isCameraActive, config.mirrorVideo, config.facingMode, config.minPeopleCount, videoRef]);

  const shouldMirrorVideo = config.mirrorVideo || config.facingMode === 'user';
  const personDetected = detections.length > 0 || simulatedFlash;

  return (
    <section
      aria-label="Monitor óptico em tempo real"
      className="flex flex-col border border-white/[0.08] bg-[#11151B] rounded-2xl overflow-hidden"
    >
      {/* Top optical metadata strip */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 text-xs text-slate-400 min-w-0">
          <span className="font-medium text-slate-200 whitespace-nowrap">
            {isCameraActive ? 'Monitoramento ativo' : 'Câmera em espera'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="truncate">
            {config.facingMode === 'environment' ? 'Câmera traseira' : 'Câmera frontal'}
          </span>
          {isCameraActive && inferenceMs > 0 && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-slate-600">
                ·
              </span>
              <span className="hidden sm:inline font-mono tabular-nums text-slate-400 whitespace-nowrap">
                {inferenceMs} ms
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
          {cooldownRemaining > 0 && (
            <span className="text-slate-400 whitespace-nowrap">
              Próximo alerta em {cooldownRemaining}s
            </span>
          )}
          <span
            className={
              personDetected
                ? 'text-amber-400 font-medium whitespace-nowrap'
                : 'text-slate-400 whitespace-nowrap'
            }
          >
            {detections.length === 1
              ? '1 pessoa'
              : `${detections.length} pessoas`}
          </span>
        </div>
      </div>

      {/* Main camera viewfinder */}
      <div
        ref={containerRef}
        className={`relative w-full aspect-[4/3] sm:aspect-video bg-[#07090C] overflow-hidden transition-colors duration-200 ${
          personDetected ? 'ring-1 ring-inset ring-amber-400/50' : ''
        }`}
      >
        {/* Live video stream */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            isCameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${shouldMirrorVideo ? '-scale-x-100' : ''}`}
        />

        {/* Real-time bounding box overlay canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Subtle geometric viewfinder corner frame markers when active */}
        {isCameraActive && (
          <div className="pointer-events-none absolute inset-4">
            <span className="absolute top-0 left-0 w-4 h-4 border-t border-l border-white/25" />
            <span className="absolute top-0 right-0 w-4 h-4 border-t border-r border-white/25" />
            <span className="absolute bottom-0 left-0 w-4 h-4 border-b border-l border-white/25" />
            <span className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-white/25" />
            {detections.length === 0 && (
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/50 to-transparent animate-scan-line" />
            )}
          </div>
        )}

        {/* Standby / Loading / Error state overlay */}
        {!isCameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.06),transparent_68%)]">
            {isStartingCamera ? (
              <div className="flex flex-col items-center gap-4 max-w-sm">
                <div className="w-14 h-14 rounded-full border border-sky-400/30 bg-sky-400/10 flex items-center justify-center text-sky-400">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-medium text-slate-100">
                    {modelStatus === 'loading'
                      ? 'Carregando modelo de visão'
                      : 'Iniciando câmera'}
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Preparando a detecção local de pessoas em tempo real no seu dispositivo.
                  </p>
                </div>
              </div>
            ) : errorMessage ? (
              <div className="flex flex-col items-center gap-4 max-w-md">
                <div className="w-12 h-12 rounded-full border border-red-400/30 bg-red-500/10 flex items-center justify-center text-red-400">
                  <CameraOff className="w-5 h-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-medium text-slate-100">
                    Câmera indisponível
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {errorMessage}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onStartCamera}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-400 text-slate-950 font-medium text-sm hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Tentar novamente
                  </button>
                  <button
                    type="button"
                    onClick={onSimulateDetection}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 font-medium text-sm hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Simular detecção
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-5 max-w-md">
                {/* Minimal optical aperture vector mark */}
                <svg
                  width="56"
                  height="56"
                  viewBox="0 0 56 56"
                  fill="none"
                  aria-hidden="true"
                  className="text-sky-400"
                >
                  <circle cx="28" cy="28" r="26" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
                  <circle cx="28" cy="28" r="15" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.25" />
                  <circle cx="28" cy="28" r="3" fill="currentColor" />
                  <path d="M28 6V12M28 44V50M6 28H12M44 28H50" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.25" />
                </svg>

                <div className="space-y-2">
                  <h2 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-slate-100 text-balance">
                    Detecção de pessoas em tempo real
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Use a câmera do celular, tablet ou computador para identificar presenças e emitir seu aviso de voz automaticamente.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onStartCamera}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-sky-400 text-slate-950 font-semibold text-sm hover:bg-sky-300 active:scale-[0.98] transition-all flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Ativar Câmera
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Voice Alert Overlay Scrim */}
        {(isSpeaking || simulatedFlash) && (
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 bg-gradient-to-t from-black/90 via-black/65 to-transparent">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex items-center gap-1 h-5 shrink-0" aria-hidden="true">
                  <span
                    className="w-1 h-3 rounded-full bg-amber-400 animate-voice-bar"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="w-1 h-5 rounded-full bg-amber-400 animate-voice-bar"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="w-1 h-4 rounded-full bg-amber-400 animate-voice-bar"
                    style={{ animationDelay: '300ms' }}
                  />
                  <span
                    className="w-1 h-3 rounded-full bg-amber-400 animate-voice-bar"
                    style={{ animationDelay: '450ms' }}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-amber-300">
                    Emitindo alerta de voz
                  </p>
                  <p className="text-sm text-slate-100 truncate">
                    {lastSpokenText || config.message}
                  </p>
                </div>
              </div>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onStopVoice}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Parar
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Tactile Viewport Controls Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-white/[0.08] border-t border-white/[0.08]">
        <button
          type="button"
          onClick={onFlipCamera}
          disabled={isStartingCamera}
          className="min-h-[52px] px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/[0.04] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Trocar câmera</span>
        </button>

        <button
          type="button"
          onClick={onToggleAudioEnabled}
          className="min-h-[52px] px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap"
        >
          {config.enabled ? (
            <>
              <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Voz ativa</span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Voz silenciada</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={isSpeaking ? onStopVoice : onTestVoice}
          className="min-h-[52px] px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap"
        >
          {isSpeaking ? (
            <>
              <Square className="w-3.5 h-3.5 text-amber-400 fill-current shrink-0" />
              <span>Parar fala</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Testar voz</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={isCameraActive ? onSimulateDetection : onSimulateDetection}
          className="min-h-[52px] px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/[0.04] transition-colors cursor-pointer whitespace-nowrap"
        >
          <UserCheck className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Simular alerta</span>
        </button>
      </div>

      {/* Secondary stop strip only on small screens when camera is active */}
      {isCameraActive && (
        <div className="sm:hidden border-t border-white/[0.08] p-3">
          <button
            type="button"
            onClick={onStopCamera}
            className="w-full min-h-[44px] rounded-xl border border-red-400/25 bg-red-500/10 text-red-300 text-sm font-medium flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors cursor-pointer"
          >
            <CameraOff className="w-4 h-4" />
            Encerrar câmera
          </button>
        </div>
      )}
    </section>
  );
};
