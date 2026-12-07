import { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { CameraFacingMode, DetectedPerson } from '../types';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

interface UsePersonDetectorOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  confidenceThreshold: number;
  facingMode: CameraFacingMode;
  keepScreenAwake: boolean;
  onPeopleDetected: (people: DetectedPerson[]) => void;
}

interface UsePersonDetectorResult {
  isCameraActive: boolean;
  isStartingCamera: boolean;
  modelStatus: ModelStatus;
  errorMessage: string | null;
  detections: DetectedPerson[];
  videoDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  inferenceMs: number;
  startCamera: (overrideFacing?: CameraFacingMode, overrideDeviceId?: string) => Promise<void>;
  stopCamera: () => void;
  toggleFacingMode: () => Promise<CameraFacingMode>;
  selectDevice: (deviceId: string) => Promise<void>;
  clearError: () => void;
}

export function usePersonDetector({
  videoRef,
  confidenceThreshold,
  facingMode,
  keepScreenAwake,
  onPeopleDetected,
}: UsePersonDetectorOptions): UsePersonDetectorResult {
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectedPerson[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [inferenceMs, setInferenceMs] = useState<number>(0);

  const modelRef = useRef<cocoSsd.ObjectDetection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const isDetectingRef = useRef<boolean>(false);
  const isCameraActiveRef = useRef<boolean>(false);
  const lastRunTimeRef = useRef<number>(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const thresholdRef = useRef(confidenceThreshold);
  thresholdRef.current = confidenceThreshold;

  const onPeopleDetectedRef = useRef(onPeopleDetected);
  onPeopleDetectedRef.current = onPeopleDetected;

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!keepScreenAwake || typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!nav.wakeLock) return;
    try {
      wakeLockRef.current = await nav.wakeLock.request('screen');
    } catch {
      // Wake lock can fail on low battery or unsupported contexts
    }
  }, [keepScreenAwake]);

  const loadModel = useCallback(async (): Promise<cocoSsd.ObjectDetection> => {
    if (modelRef.current) return modelRef.current;

    setModelStatus('loading');
    try {
      await tf.ready();
      const loaded = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      modelRef.current = loaded;
      setModelStatus('ready');
      return loaded;
    } catch (err) {
      setModelStatus('error');
      throw err;
    }
  }, []);

  const refreshVideoDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
    } catch {
      // Ignore device listing failures
    }
  }, []);

  const stopCamera = useCallback(() => {
    isCameraActiveRef.current = false;
    setIsCameraActive(false);
    setIsStartingCamera(false);
    setDetections([]);
    setInferenceMs(0);

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    void releaseWakeLock();
  }, [releaseWakeLock, videoRef]);

  const startDetectionLoop = useCallback(() => {
    const step = async () => {
      if (!isCameraActiveRef.current) return;

      const video = videoRef.current;
      const model = modelRef.current;
      const now = performance.now();

      if (
        video &&
        model &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        !isDetectingRef.current &&
        now - lastRunTimeRef.current >= 130
      ) {
        isDetectingRef.current = true;
        lastRunTimeRef.current = now;
        const startT = performance.now();

        try {
          const predictions = await model.detect(video, 10, thresholdRef.current);
          const people: DetectedPerson[] = predictions
            .filter((p) => p.class === 'person' && p.score >= thresholdRef.current)
            .map((p, index) => ({
              id: index + 1,
              bbox: p.bbox,
              score: p.score,
            }));

          if (isCameraActiveRef.current) {
            setDetections(people);
            setInferenceMs(Math.round(performance.now() - startT));
            onPeopleDetectedRef.current(people);
          }
        } catch {
          // Skip transient frame inference errors
        } finally {
          isDetectingRef.current = false;
        }
      }

      if (isCameraActiveRef.current) {
        rafIdRef.current = requestAnimationFrame(step);
      }
    };

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = requestAnimationFrame(step);
  }, [videoRef]);

  const startCamera = useCallback(
    async (overrideFacing?: CameraFacingMode, overrideDeviceId?: string) => {
      setErrorMessage(null);
      setIsStartingCamera(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          'Seu navegador não oferece suporte ao acesso à câmera neste ambiente. Utilize HTTPS ou um navegador compatível.'
        );
        setIsStartingCamera(false);
        return;
      }

      try {
        // Stop any existing stream cleanly first
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }

        const activeFacing = overrideFacing ?? facingMode;
        const videoConstraints: MediaTrackConstraints = overrideDeviceId
          ? {
              deviceId: { exact: overrideDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: activeFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const streamPromise = navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });

        // Load AI vision model in parallel with camera initialization
        const [stream] = await Promise.all([streamPromise, loadModel()]);

        streamRef.current = stream;
        const activeTrack = stream.getVideoTracks()[0];
        if (activeTrack) {
          const settings = activeTrack.getSettings();
          if (settings.deviceId) {
            setSelectedDeviceId(settings.deviceId);
          }
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        isCameraActiveRef.current = true;
        setIsCameraActive(true);
        setIsStartingCamera(false);

        await refreshVideoDevices();
        await requestWakeLock();
        startDetectionLoop();
      } catch (err) {
        stopCamera();
        const error = err as DOMException | Error;
        if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
          setErrorMessage(
            'Permissão da câmera negada. Autorize o acesso à câmera nas configurações do navegador e tente novamente.'
          );
        } else if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
          setErrorMessage(
            'Nenhuma câmera foi encontrada neste dispositivo. Você ainda pode testar os alertas com o botão Simular Detecção.'
          );
        } else if (error?.name === 'NotReadableError') {
          setErrorMessage(
            'A câmera já está em uso por outro aplicativo. Feche o outro aplicativo e tente novamente.'
          );
        } else {
          setErrorMessage(
            'Não foi possível iniciar o monitoramento visual. Verifique a conexão e a permissão da câmera.'
          );
        }
      }
    },
    [
      facingMode,
      loadModel,
      refreshVideoDevices,
      requestWakeLock,
      startDetectionLoop,
      stopCamera,
      videoRef,
    ]
  );

  const toggleFacingMode = useCallback(async (): Promise<CameraFacingMode> => {
    const nextFacing: CameraFacingMode =
      facingMode === 'environment' ? 'user' : 'environment';
    if (isCameraActiveRef.current) {
      await startCamera(nextFacing);
    }
    return nextFacing;
  }, [facingMode, startCamera]);

  const selectDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (isCameraActiveRef.current) {
        await startCamera(undefined, deviceId);
      }
    },
    [startCamera]
  );

  // Re-acquire wake lock if tab becomes visible again while monitoring
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isCameraActiveRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [requestWakeLock]);

  useEffect(() => {
    if (!keepScreenAwake) {
      void releaseWakeLock();
    } else if (isCameraActiveRef.current) {
      void requestWakeLock();
    }
  }, [keepScreenAwake, releaseWakeLock, requestWakeLock]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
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
    clearError: () => setErrorMessage(null),
  };
}
