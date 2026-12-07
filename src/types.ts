export type CameraFacingMode = 'environment' | 'user';

export type MobileSection = 'monitor' | 'painel' | 'historico';

export interface DetectedPerson {
  id: number;
  bbox: [number, number, number, number]; // [x, y, width, height] in video pixel coordinates
  score: number; // 0 to 1
}

export interface MessagePreset {
  id: string;
  label: string;
  text: string;
  isCustom?: boolean;
}

export interface AlertConfig {
  message: string;
  voiceURI: string;
  rate: number; // 0.6 to 1.6
  pitch: number; // 0.6 to 1.5
  volume: number; // 0 to 1
  enabled: boolean;
  playChime: boolean;
  confidenceThreshold: number; // 0.4 to 0.9
  cooldownSeconds: number; // 3 to 60
  minPeopleCount: number; // 1 to 5
  mirrorVideo: boolean;
  keepScreenAwake: boolean;
  facingMode: CameraFacingMode;
}

export interface DetectionEvent {
  id: string;
  timestamp: number;
  peopleCount: number;
  maxConfidence: number;
  spokenMessage: string;
  simulated?: boolean;
}

export const DEFAULT_PRESETS: MessagePreset[] = [
  {
    id: 'seguranca',
    label: 'Segurança',
    text: 'Atenção! Presença humana detectada na área monitorada.',
  },
  {
    id: 'boas-vindas',
    label: 'Recepção',
    text: 'Olá! Seja bem-vindo. Um atendente estará com você em instantes.',
  },
  {
    id: 'area-restrita',
    label: 'Área restrita',
    text: 'Aviso de acesso. Esta é uma área restrita sob monitoramento em tempo real.',
  },
  {
    id: 'contagem',
    label: 'Com contagem',
    text: 'Alerta às {hora}. Detectada presença de {quantidade} no ambiente.',
  },
];

export const DEFAULT_CONFIG: AlertConfig = {
  message: DEFAULT_PRESETS[0].text,
  voiceURI: '',
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
  enabled: true,
  playChime: true,
  confidenceThreshold: 0.6,
  cooldownSeconds: 8,
  minPeopleCount: 1,
  mirrorVideo: false,
  keepScreenAwake: true,
  facingMode: 'environment',
};
