import React, { useState } from 'react';
import {
  Check,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AlertConfig, MessagePreset } from '../types';

interface ControlPanelProps {
  config: AlertConfig;
  presets: MessagePreset[];
  voices: SpeechSynthesisVoice[];
  videoDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  isSpeaking: boolean;
  isSpeechSupported: boolean;
  onUpdateConfig: (patch: Partial<AlertConfig>) => void;
  onResetConfig: () => void;
  onAddPreset: (label: string, text: string) => void;
  onDeletePreset: (id: string) => void;
  onSelectDevice: (deviceId: string) => void;
  onTestVoice: () => void;
  onStopVoice: () => void;
}

type PanelTab = 'voz' | 'deteccao';

export const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  presets,
  voices,
  videoDevices,
  selectedDeviceId,
  isSpeaking,
  isSpeechSupported,
  onUpdateConfig,
  onResetConfig,
  onAddPreset,
  onDeletePreset,
  onSelectDevice,
  onTestVoice,
  onStopVoice,
}) => {
  const [activeTab, setActiveTab] = useState<PanelTab>('voz');
  const [showNewPresetForm, setShowNewPresetForm] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleMessageChange = (value: string) => {
    onUpdateConfig({ message: value });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  const insertToken = (token: string) => {
    const trimmed = config.message.trimEnd();
    const separator = trimmed.length > 0 ? ' ' : '';
    handleMessageChange(`${trimmed}${separator}${token}`);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newPresetLabel.trim();
    const text = config.message.trim();
    if (!label || !text) return;
    onAddPreset(label, text);
    setNewPresetLabel('');
    setShowNewPresetForm(false);
  };

  return (
    <aside
      aria-label="Painel de controle de alertas"
      className="flex flex-col border border-white/[0.08] bg-[#11151B] rounded-2xl overflow-hidden h-full"
    >
      {/* Panel Header & Segmented Switch */}
      <div className="px-5 pt-5 pb-4 border-b border-white/[0.08] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-medium tracking-tight text-slate-100">
            Painel de Controle
          </h2>
          <span className="text-xs text-slate-400 whitespace-nowrap">
            {savedNotice ? 'Alterações salvas' : 'Salvo no dispositivo'}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Seções do painel de controle"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090B0E] border border-white/[0.06]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'voz'}
            onClick={() => setActiveTab('voz')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'voz'
                ? 'bg-[#1A212B] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Mensagem de Voz</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'deteccao'}
            onClick={() => setActiveTab('deteccao')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'deteccao'
                ? 'bg-[#1A212B] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Detecção</span>
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-5 flex-1 overflow-y-auto space-y-6">
        {activeTab === 'voz' ? (
          <>
            {/* Custom Message Input */}
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="custom-voice-message"
                  className="text-sm font-medium text-slate-200"
                >
                  Mensagem personalizada
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {config.message.length}/240
                </span>
              </div>

              <textarea
                id="custom-voice-message"
                rows={3}
                maxLength={240}
                value={config.message}
                onChange={(e) => handleMessageChange(e.target.value)}
                placeholder="Digite a frase que será falada automaticamente ao detectar uma pessoa..."
                className="w-full rounded-xl bg-[#090B0E] border border-white/[0.1] px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/70 transition-colors resize-none leading-relaxed"
              />

              {/* Dynamic Variable Insertion Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">Inserir:</span>
                  <button
                    type="button"
                    onClick={() => insertToken('{quantidade}')}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-mono text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    + {'{quantidade}'}
                  </button>
                  <button
                    type="button"
                    onClick={() => insertToken('{hora}')}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-mono text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    + {'{hora}'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={isSpeaking ? onStopVoice : onTestVoice}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-sky-400 text-slate-950 font-medium text-xs hover:bg-sky-300 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span>Parar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>Ouvir agora</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="space-y-3 pt-4 border-t border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-200">
                  Mensagens prontas
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewPresetForm((v) => !v)}
                  className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Salvar atual
                </button>
              </div>

              {showNewPresetForm && (
                <form
                  onSubmit={handleSavePreset}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newPresetLabel}
                    onChange={(e) => setNewPresetLabel(e.target.value)}
                    placeholder="Nome do modelo (ex: Portaria)"
                    maxLength={28}
                    className="flex-1 min-w-0 min-h-[40px] rounded-lg bg-[#090B0E] border border-white/[0.12] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/70"
                  />
                  <button
                    type="submit"
                    disabled={!newPresetLabel.trim() || !config.message.trim()}
                    className="min-h-[40px] px-3.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-semibold hover:bg-sky-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Salvar
                  </button>
                </form>
              )}

              <div className="grid grid-cols-2 gap-2">
                {presets.map((preset) => {
                  const isActive = config.message.trim() === preset.text.trim();
                  return (
                    <div
                      key={preset.id}
                      className={`group flex items-center rounded-xl border transition-colors ${
                        isActive
                          ? 'border-sky-400/60 bg-sky-400/10 text-sky-200'
                          : 'border-white/[0.08] bg-[#090B0E] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleMessageChange(preset.text)}
                        className="flex-1 min-h-[42px] px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer truncate"
                      >
                        <span className="truncate">{preset.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </button>
                      {preset.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeletePreset(preset.id)}
                          aria-label={`Remover modelo ${preset.label}`}
                          className="min-h-[42px] px-2.5 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Speech Voice & Acoustics */}
            <div className="space-y-4 pt-4 border-t border-white/[0.07]">
              <div className="space-y-2">
                <label
                  htmlFor="voice-select"
                  className="block text-sm font-medium text-slate-200"
                >
                  Voz do sintetizador
                </label>
                {isSpeechSupported ? (
                  <select
                    id="voice-select"
                    value={config.voiceURI}
                    onChange={(e) => onUpdateConfig({ voiceURI: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl bg-[#090B0E] border border-white/[0.1] px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-400/70"
                  >
                    <option value="">Automática (Português prioritário)</option>
                    {voices.map((voice) => (
                      <option key={voice.voiceURI} value={voice.voiceURI}>
                        {voice.name} ({voice.lang})
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-amber-300">
                    Este navegador não suporta síntese de voz (Web Speech API).
                  </p>
                )}
              </div>

              {/* Sliders */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="voice-volume" className="text-slate-300">
                      Volume do alerta
                    </label>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(config.volume * 100)}%
                    </span>
                  </div>
                  <input
                    id="voice-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={config.volume}
                    onChange={(e) =>
                      onUpdateConfig({ volume: parseFloat(e.target.value) })
                    }
                    className="w-full sentinela-slider"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="voice-rate" className="text-slate-300">
                        Velocidade
                      </label>
                      <span className="font-mono tabular-nums text-slate-400">
                        {config.rate.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      id="voice-rate"
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.1}
                      value={config.rate}
                      onChange={(e) =>
                        onUpdateConfig({ rate: parseFloat(e.target.value) })
                      }
                      className="w-full sentinela-slider"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="voice-pitch" className="text-slate-300">
                        Tom de voz
                      </label>
                      <span className="font-mono tabular-nums text-slate-400">
                        {config.pitch.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="voice-pitch"
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.1}
                      value={config.pitch}
                      onChange={(e) =>
                        onUpdateConfig({ pitch: parseFloat(e.target.value) })
                      }
                      className="w-full sentinela-slider"
                    />
                  </div>
                </div>
              </div>

              {/* Chime Toggle */}
              <div className="flex items-center justify-between gap-4 pt-2">
                <div>
                  <p className="text-sm font-medium text-slate-200">
                    Sinal sonoro pré-aviso
                  </p>
                  <p className="text-xs text-slate-400">
                    Emite um toque breve antes da mensagem falada
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.playChime}
                  onClick={() => onUpdateConfig({ playChime: !config.playChime })}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    config.playChime ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-slate-950 transition-transform ${
                      config.playChime ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Master Alert Switch */}
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.07]">
              <div>
                <p className="text-sm font-medium text-slate-200">
                  Alerta automático por voz
                </p>
                <p className="text-xs text-slate-400">
                  Fala automaticamente ao identificar pessoas na câmera
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.enabled}
                onClick={() => onUpdateConfig({ enabled: !config.enabled })}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  config.enabled ? 'bg-emerald-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-slate-950 transition-transform ${
                    config.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Detection Sensitivity */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="confidence-slider" className="font-medium text-slate-200">
                  Confiança mínima
                </label>
                <span className="font-mono tabular-nums text-sky-400">
                  {Math.round(config.confidenceThreshold * 100)}%
                </span>
              </div>
              <input
                id="confidence-slider"
                type="range"
                min={0.4}
                max={0.9}
                step={0.05}
                value={config.confidenceThreshold}
                onChange={(e) =>
                  onUpdateConfig({
                    confidenceThreshold: parseFloat(e.target.value),
                  })
                }
                className="w-full sentinela-slider"
              />
              <p className="text-xs text-slate-400">
                Valores mais altos reduzem falsos alertas em ambientes com pouca luz.
              </p>
            </div>

            {/* Cooldown Interval */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="cooldown-slider" className="font-medium text-slate-200">
                  Intervalo entre alertas
                </label>
                <span className="font-mono tabular-nums text-sky-400">
                  {config.cooldownSeconds}s
                </span>
              </div>
              <input
                id="cooldown-slider"
                type="range"
                min={3}
                max={60}
                step={1}
                value={config.cooldownSeconds}
                onChange={(e) =>
                  onUpdateConfig({
                    cooldownSeconds: parseInt(e.target.value, 10),
                  })
                }
                className="w-full sentinela-slider"
              />
              <p className="text-xs text-slate-400">
                Tempo mínimo de espera antes de repetir a mensagem enquanto houver alguém visível.
              </p>
            </div>

            {/* Minimum People Count */}
            <div className="space-y-2.5">
              <span className="block text-sm font-medium text-slate-200">
                Disparar a partir de quantas pessoas
              </span>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => onUpdateConfig({ minPeopleCount: count })}
                    className={`min-h-[42px] rounded-xl font-mono text-sm font-medium border transition-colors cursor-pointer ${
                      config.minPeopleCount === count
                        ? 'border-sky-400 bg-sky-400/15 text-sky-300'
                        : 'border-white/[0.08] bg-[#090B0E] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera Device Selector (when multiple lenses exist) */}
            {videoDevices.length > 1 && (
              <div className="space-y-2 pt-3 border-t border-white/[0.07]">
                <label
                  htmlFor="camera-device-select"
                  className="block text-sm font-medium text-slate-200"
                >
                  Lente da câmera
                </label>
                <select
                  id="camera-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => onSelectDevice(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#090B0E] border border-white/[0.1] px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-sky-400/70"
                >
                  {videoDevices.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Câmera ${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Utility Switches */}
            <div className="space-y-4 pt-3 border-t border-white/[0.07]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-200">
                    Espelhar imagem
                  </p>
                  <p className="text-xs text-slate-400">
                    Inverte horizontalmente a câmera traseira
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.mirrorVideo}
                  onClick={() =>
                    onUpdateConfig({ mirrorVideo: !config.mirrorVideo })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    config.mirrorVideo ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-slate-950 transition-transform ${
                      config.mirrorVideo ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-200">
                    Manter tela ativa
                  </p>
                  <p className="text-xs text-slate-400">
                    Evita o bloqueio automático em celulares e tablets
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.keepScreenAwake}
                  onClick={() =>
                    onUpdateConfig({ keepScreenAwake: !config.keepScreenAwake })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    config.keepScreenAwake ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-slate-950 transition-transform ${
                      config.keepScreenAwake ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Reset defaults */}
            <div className="pt-4 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={onResetConfig}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/[0.1] text-slate-300 hover:text-slate-100 hover:bg-white/[0.04] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar configurações padrão
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
