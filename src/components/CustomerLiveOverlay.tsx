import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Subtitles,
  RefreshCw,
  Volume2,
  AlertCircle,
  X,
  Receipt,
  CheckCircle2,
} from 'lucide-react';
import { InvoiceOrderData } from './BrandedInvoiceModal';
import { AdaptiveVoiceVad } from '../utils/adaptiveVoiceVad';

interface CustomerLiveOverlayProps {
  isOpen: boolean;
  sessionId: string;
  chatToken?: string;
  onClose: () => void;
  onOrderConfirmed?: (order: InvoiceOrderData) => void;
  onTurnsCompleted?: () => void;
  embedded?: boolean;
}

const CUSTOMER_TOOL_LABELS: Record<string, string> = {
  search_products_and_stock: '📦 স্টক ও দাম দেখা হচ্ছে...',
  get_store_delivery_and_policies: '🚚 ডেলিভারি ও পলিসি দেখা হচ্ছে...',
  verify_bangladesh_address: '📍 জেলা ও থানা যাচাই হচ্ছে...',
  place_customer_order: '🛍️ অর্ডার কনফার্ম করা হচ্ছে...',
  request_human_agent: '👨‍💼 লাইভ টিমকে জানানো হচ্ছে...',
};

type CustomerPersonaId = 'shuvo' | 'attitude_boy' | 'alone_boy' | 'nabila';
type CustomerVoiceName = 'Fenrir' | 'Charon' | 'Aoede';
type ConnectionState = 'connecting' | 'listening' | 'speaking' | 'muted' | 'error' | 'closed';

const CUSTOMER_PERSONAS: { id: CustomerPersonaId; voice: CustomerVoiceName; label: string; displayName: string }[] = [
  { id: 'shuvo', voice: 'Fenrir', label: 'Shuvo · মূল কণ্ঠ (ছেলে)', displayName: 'Shuvo · Customer Support' },
  { id: 'attitude_boy', voice: 'Fenrir', label: 'Attitude Boy (ছেলে)', displayName: 'Attitude Boy · Customer Support' },
  { id: 'alone_boy', voice: 'Charon', label: 'Alone Boy (ছেলে)', displayName: 'Alone Boy · Customer Support' },
  { id: 'nabila', voice: 'Aoede', label: 'নাবিলা (মেয়ে)', displayName: 'নাবিলা · Customer Support' },
];

const WORKLET_PROCESSOR_CODE = `
class CustomerPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Float32Array(512);
    this._offset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const channel = input[0];
      let i = 0;
      while (i < channel.length) {
        const remaining = 512 - this._offset;
        const toCopy = Math.min(remaining, channel.length - i);
        this._buffer.set(channel.subarray(i, i + toCopy), this._offset);
        this._offset += toCopy;
        i += toCopy;
        if (this._offset >= 512) {
          this.port.postMessage(this._buffer.slice(0));
          this._offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('customer-pcm-capture-processor', CustomerPcmCaptureProcessor);
`;

function downsampleFloat32(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || fromRate <= 0) return input;
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(low + 1, input.length - 1);
    const frac = srcIndex - low;
    output[i] = input[low] * (1 - frac) + input[high] * frac;
  }
  return output;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768.0;
  }
  return float32;
}

export const CustomerLiveOverlay: React.FC<CustomerLiveOverlayProps> = ({
  isOpen,
  sessionId,
  chatToken = '',
  onClose,
  onOrderConfirmed,
  onTurnsCompleted,
  embedded = true,
}) => {
  const [selectedPersona, setSelectedPersona] = useState<CustomerPersonaId>('shuvo');
  const [connState, setConnState] = useState<ConnectionState>('connecting');
  const [statusMessage, setStatusMessage] = useState<string>('Customer Support-এ যুক্ত হচ্ছি...');
  const [toolActivity, setToolActivity] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [userCaption, setUserCaption] = useState<string>('');
  const [aiCaption, setAiCaption] = useState<string>('');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [confirmedOrderCard, setConfirmedOrderCard] = useState<InvoiceOrderData | null>(null);
  const [isAudioBlocked, setIsAudioBlocked] = useState<boolean>(false);

  const isMutedRef = useRef<boolean>(false);
  isMutedRef.current = isMuted;

  const connStateRef = useRef<ConnectionState>('connecting');
  connStateRef.current = connState;

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const micLevelRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const pendingUserRef = useRef<string>('');
  const pendingAiRef = useRef<string>('');
  const aiAudioStartedForTurnRef = useRef<boolean>(false);
  const turnCompleteArrivedRef = useRef<boolean>(false);
  const captionRevealTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const sessionModeRef = useRef<'live' | 'cascade' | 'cartesia_agent'>('live');
  const adaptiveVadRef = useRef<AdaptiveVoiceVad>(new AdaptiveVoiceVad());
  const activeTurnIdRef = useRef<number | null>(null);
  const playbackTurnActiveRef = useRef<boolean>(false);
  const agentSpeechEndAtRef = useRef<number>(0);
  const playbackWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(false);

  const clearCaptionTimers = useCallback(() => {
    captionRevealTimersRef.current.forEach((t) => clearTimeout(t));
    captionRevealTimersRef.current.clear();
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    clearCaptionTimers();
    if (playbackWatchdogRef.current) {
      clearTimeout(playbackWatchdogRef.current);
      playbackWatchdogRef.current = null;
    }
    if (playbackTurnActiveRef.current || activeSourcesRef.current.size > 0) {
      agentSpeechEndAtRef.current = performance.now();
    }
    playbackTurnActiveRef.current = false;
    aiAudioStartedForTurnRef.current = false;
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore stopped source
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, [clearCaptionTimers]);

  const cleanupSession = useCallback(() => {
    stopPlaybackQueue();

    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {}
      workletNodeRef.current = null;
    }
    if (scriptNodeRef.current) {
      try {
        scriptNodeRef.current.onaudioprocess = null;
        scriptNodeRef.current.disconnect();
      } catch {}
      scriptNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      try { inputCtxRef.current.close(); } catch {}
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      try { outputCtxRef.current.close(); } catch {}
      outputCtxRef.current = null;
    }
    analyserRef.current = null;

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'close' }));
        }
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    micLevelRef.current = 0;
    turnCompleteArrivedRef.current = false;
    activeTurnIdRef.current = null;
    playbackTurnActiveRef.current = false;
    agentSpeechEndAtRef.current = 0;
    sessionModeRef.current = 'live';
    adaptiveVadRef.current.reset();
  }, [stopPlaybackQueue]);

  const schedulePcm24kAudio = useCallback((base64Data: string) => {
    const outputCtx = outputCtxRef.current;
    const analyser = analyserRef.current;
    if (!outputCtx || !analyser) return;

    if (playbackWatchdogRef.current) {
      clearTimeout(playbackWatchdogRef.current);
      playbackWatchdogRef.current = null;
    }

    if (outputCtx.state === 'suspended') {
      outputCtx
        .resume()
        .then(() => {
          setIsAudioBlocked(false);
          if (mountedRef.current && activeSourcesRef.current.size > 0) {
            aiAudioStartedForTurnRef.current = true;
            if (pendingAiRef.current.trim()) {
              setAiCaption(pendingAiRef.current);
            }
          }
        })
        .catch(() => setIsAudioBlocked(true));
    } else {
      setIsAudioBlocked((prev) => (prev ? false : prev));
    }

    const float32 = base64Pcm16ToFloat32(base64Data);
    if (float32.length === 0) return;

    const now = outputCtx.currentTime;
    const isOpeningOrGapRecovery = nextStartTimeRef.current <= now + 0.002;
    if (isOpeningOrGapRecovery) {
      // 20ms jitter cushion + 2ms linear fade-in ramp prevents clicks/pops without delaying first audio
      nextStartTimeRef.current = now + 0.02;
      const rampLen = Math.min(48, float32.length);
      for (let i = 0; i < rampLen; i++) {
        float32[i] *= i / rampLen;
      }
    }

    const audioBuffer = outputCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const scheduledStartTime = nextStartTimeRef.current;

    const source = outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(analyser);

    playbackTurnActiveRef.current = true;
    activeSourcesRef.current.add(source);
    setConnState((prev) => (prev === 'error' || prev === 'closed' ? prev : 'speaking'));
    setStatusMessage('উত্তর দিচ্ছে...');

    // Never reveal agent caption text before voice audio actually starts playing in speaker hardware
    if (!aiAudioStartedForTurnRef.current && captionRevealTimersRef.current.size === 0) {
      const revealDelayMs = Math.max(15, Math.round((scheduledStartTime - now) * 1000) + 15);
      const revealTimer = setTimeout(() => {
        captionRevealTimersRef.current.delete(revealTimer);
        if (!mountedRef.current) return;
        const ctx = outputCtxRef.current;
        if (!ctx || ctx.state === 'suspended' || activeSourcesRef.current.size === 0) return;
        aiAudioStartedForTurnRef.current = true;
        if (pendingAiRef.current.trim()) {
          setAiCaption(pendingAiRef.current);
        }
      }, revealDelayMs);
      captionRevealTimersRef.current.add(revealTimer);
    }

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && mountedRef.current) {
        const shouldWaitForTurnComplete =
          sessionModeRef.current === 'cascade' && !turnCompleteArrivedRef.current;

        if (shouldWaitForTurnComplete) {
          // Hold speaking guard across brief inter-chunk network gaps so speaker reverb never triggers phantom barge-in
          if (playbackWatchdogRef.current) clearTimeout(playbackWatchdogRef.current);
          playbackWatchdogRef.current = setTimeout(() => {
            playbackWatchdogRef.current = null;
            if (!mountedRef.current || activeSourcesRef.current.size > 0) return;
            playbackTurnActiveRef.current = false;
            agentSpeechEndAtRef.current = performance.now();
            turnCompleteArrivedRef.current = false;
            aiAudioStartedForTurnRef.current = false;
            if (isMutedRef.current) {
              setConnState('muted');
              setStatusMessage('মাইক্রোফোন মিউট করা আছে');
            } else {
              setConnState((prev) => (prev === 'speaking' ? 'listening' : prev));
              setStatusMessage('শুনছি... বাংলায় কথা বলুন');
            }
          }, 2500);
          return;
        }

        if (playbackWatchdogRef.current) {
          clearTimeout(playbackWatchdogRef.current);
          playbackWatchdogRef.current = null;
        }
        playbackTurnActiveRef.current = false;
        agentSpeechEndAtRef.current = performance.now();

        if (turnCompleteArrivedRef.current) {
          turnCompleteArrivedRef.current = false;
          aiAudioStartedForTurnRef.current = false;
          onTurnsCompleted?.();
        }
        if (isMutedRef.current) {
          setConnState('muted');
          setStatusMessage('মাইক্রোফোন মিউট করা আছে');
        } else {
          setConnState((prev) => (prev === 'speaking' ? 'listening' : prev));
          setStatusMessage('শুনছি... বাংলায় কথা বলুন');
        }
      }
    };

    source.start(scheduledStartTime);
    nextStartTimeRef.current += audioBuffer.duration;
  }, [onTurnsCompleted]);

  const startLiveSession = useCallback(async (personaToUse: CustomerPersonaId, engineOverride: 'auto' | 'gemini' = 'auto') => {
    const personaMeta = CUSTOMER_PERSONAS.find((p) => p.id === personaToUse) || CUSTOMER_PERSONAS[0];
    cleanupSession();
    setErrorDetail(null);
    setConnState('connecting');
    setStatusMessage('Customer Support-এ যুক্ত হচ্ছি...');
    setUserCaption('');
    setAiCaption('');
    pendingUserRef.current = '';
    pendingAiRef.current = '';
    aiAudioStartedForTurnRef.current = false;
    turnCompleteArrivedRef.current = false;
    activeTurnIdRef.current = null;
    playbackTurnActiveRef.current = false;
    agentSpeechEndAtRef.current = 0;

    if (!navigator?.mediaDevices?.getUserMedia) {
      setConnState('error');
      setErrorDetail('আপনার ব্রাউজার লাইভ ভয়েস কল সাপোর্ট করে না। অনুগ্রহ করে Google Chrome ব্যবহার করুন।');
      return;
    }

    try {
      // Create AudioContexts BEFORE awaiting getUserMedia so mobile browsers retain user-gesture audio unlock
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      let inputCtx: AudioContext;
      let outputCtx: AudioContext;
      try {
        inputCtx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        inputCtx = new AudioCtx();
      }
      try {
        outputCtx = new AudioCtx({ sampleRate: 24000 });
      } catch {
        outputCtx = new AudioCtx();
      }
      inputCtx.resume().catch(() => {});
      outputCtx.resume().catch(() => {});
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        try { inputCtx.close(); } catch {}
        try { outputCtx.close(); } catch {}
        inputCtxRef.current = null;
        outputCtxRef.current = null;
        return;
      }
      mediaStreamRef.current = stream;

      await inputCtx.resume().catch(() => {});
      await outputCtx.resume().catch(() => {});
      setIsAudioBlocked(outputCtx.state === 'suspended');

      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(outputCtx.destination);
      analyserRef.current = analyser;
      nextStartTimeRef.current = outputCtx.currentTime;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let activeSessionId = sessionId || localStorage.getItem('giftghor_chat_session_id') || '';
      let activeChatToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
      if (!activeSessionId || !activeChatToken) {
        try {
          const initRes = await fetch('/api/chat/session/init', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: activeSessionId || undefined }),
          });
          const initData = await initRes.json().catch(() => null);
          if (initData?.sessionId && initData?.chatToken) {
            activeSessionId = initData.sessionId;
            activeChatToken = initData.chatToken;
            localStorage.setItem('giftghor_chat_session_id', activeSessionId);
            localStorage.setItem('giftghor_chat_token', activeChatToken);
          }
        } catch {}
      }
      if (!activeSessionId) {
        activeSessionId = `ghor-live-${Date.now()}`;
      }
      const wsUrl = `${wsProtocol}//${window.location.host}/api/chat/live-voice?sessionId=${encodeURIComponent(activeSessionId)}&chatToken=${encodeURIComponent(activeChatToken)}&voice=${encodeURIComponent(personaMeta.voice)}&persona=${encodeURIComponent(personaMeta.id)}&engine=${encodeURIComponent(engineOverride)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const sendWsJson = (payload: Record<string, any>) => {
        try {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(payload));
          }
        } catch {
          // ignore transient socket errors
        }
      };

      const handlePcmFrame = (rawSamples: Float32Array) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        if (connStateRef.current === 'connecting' || connStateRef.current === 'error' || connStateRef.current === 'closed') {
          return;
        }

        let sumSq = 0;
        for (let i = 0; i < rawSamples.length; i++) {
          sumSq += rawSamples[i] * rawSamples[i];
        }
        const rms = Math.sqrt(sumSq / rawSamples.length);

        if (isMutedRef.current) {
          micLevelRef.current = 0;
          return;
        }

        micLevelRef.current = Math.min(1, rms * 5.5);

        const pcm16k =
          inputCtx.sampleRate === 16000
            ? rawSamples
            : downsampleFloat32(rawSamples, inputCtx.sampleRate, 16000);

        const base64Audio = float32ToPcm16Base64(pcm16k);

        if (sessionModeRef.current === 'cascade') {
          const beginSpeechTurn = (preroll: string[], isBargeIn: boolean) => {
            if (isBargeIn) {
              stopPlaybackQueue();
              turnCompleteArrivedRef.current = false;
              sendWsJson({ type: 'interrupt' });
            } else {
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              turnCompleteArrivedRef.current = false;
            }
            pendingAiRef.current = '';
            setAiCaption('');
            pendingUserRef.current = '';
            setUserCaption('');
            setConnState('listening');
            setStatusMessage('শুনছি... বাংলায় কথা বলুন');
            sendWsJson({ type: 'speech_start' });
            for (const frame of preroll) {
              sendWsJson({ type: 'audio', data: frame });
            }
          };

          const isAgentSpeakingNow =
            playbackTurnActiveRef.current ||
            activeSourcesRef.current.size > 0 ||
            performance.now() - agentSpeechEndAtRef.current < 220;

          const frameDurationMs = (pcm16k.length / 16000) * 1000;

          adaptiveVadRef.current.processFrame(
            base64Audio,
            rms,
            isAgentSpeakingNow,
            {
              onBargeIn: (preroll) => beginSpeechTurn(preroll, true),
              onSpeechStart: (preroll) => beginSpeechTurn(preroll, false),
              onSpeechAudio: (frame) => sendWsJson({ type: 'audio', data: frame }),
              onSpeechEnd: () => {
                sendWsJson({ type: 'speech_end' });
                if (!playbackTurnActiveRef.current && activeSourcesRef.current.size === 0 && !isMutedRef.current) {
                  setStatusMessage('উত্তর তৈরি হচ্ছে...');
                }
              },
            },
            frameDurationMs
          );
          return;
        }

        if (sessionModeRef.current === 'cartesia_agent') {
          sendWsJson({ type: 'audio', data: base64Audio, sampleRate: 16000 });
          return;
        }

        sendWsJson({ type: 'audio', data: base64Audio });
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      silentGain.connect(inputCtx.destination);

      let workletAttached = false;
      if (inputCtx.audioWorklet) {
        try {
          const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
          const blobUrl = URL.createObjectURL(blob);
          await inputCtx.audioWorklet.addModule(blobUrl);
          URL.revokeObjectURL(blobUrl);

          const workletNode = new AudioWorkletNode(inputCtx, 'customer-pcm-capture-processor');
          workletNode.port.onmessage = (ev) => {
            if (ev.data instanceof Float32Array) {
              handlePcmFrame(ev.data);
            }
          };
          source.connect(workletNode);
          workletNode.connect(silentGain);
          workletNodeRef.current = workletNode;
          workletAttached = true;
        } catch {
          // fallback to ScriptProcessor
        }
      }

      if (!workletAttached) {
        const scriptNode = inputCtx.createScriptProcessor(2048, 1, 1);
        scriptNode.onaudioprocess = (e) => {
          handlePcmFrame(e.inputBuffer.getChannelData(0));
        };
        source.connect(scriptNode);
        scriptNode.connect(silentGain);
        scriptNodeRef.current = scriptNode;
      }

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const payload = JSON.parse(event.data);

          const isStaleCascadeTurn =
            sessionModeRef.current === 'cascade' &&
            typeof payload.turnId === 'number' &&
            activeTurnIdRef.current !== null &&
            payload.turnId !== activeTurnIdRef.current;

          if (payload.type === 'status') {
            setStatusMessage(payload.message || 'Customer Support-এ সংযোগ হচ্ছে...');
          } else if (payload.type === 'ready') {
            sessionModeRef.current =
              payload.mode === 'cartesia_agent'
                ? 'cartesia_agent'
                : payload.mode === 'cascade'
                  ? 'cascade'
                  : 'live';
            activeTurnIdRef.current = null;
            playbackTurnActiveRef.current = false;
            adaptiveVadRef.current.reset();
            setConnState(isMutedRef.current ? 'muted' : 'listening');
            setStatusMessage(
              isMutedRef.current
                ? 'মাইক্রোফোন মিউট করা আছে'
                : 'Customer Support সংযুক্ত! বাংলায় কথা বলুন...'
            );
          } else if (payload.type === 'engine_fallback') {
            // Silent internal failover; if direct cascade failed TTS, cleanly fall back to live audio session
            if (sessionModeRef.current === 'cascade' && payload.engine === 'gemini') {
              startLiveSession(personaToUse, 'gemini');
              return;
            }
          } else if (payload.type === 'turn_start') {
            activeTurnIdRef.current = typeof payload.turnId === 'number' ? payload.turnId : null;
            playbackTurnActiveRef.current = false;
            if (playbackWatchdogRef.current) {
              clearTimeout(playbackWatchdogRef.current);
              playbackWatchdogRef.current = null;
            }
            clearCaptionTimers();
            aiAudioStartedForTurnRef.current = false;
            turnCompleteArrivedRef.current = false;
            pendingAiRef.current = '';
            setAiCaption('');
          } else if (payload.type === 'audio' && payload.data) {
            if (isStaleCascadeTurn) return;
            schedulePcm24kAudio(payload.data);
          } else if (payload.type === 'input_transcript' && payload.text) {
            if (sessionModeRef.current === 'cascade' || payload.isBackgroundStt) {
              pendingUserRef.current = payload.text;
              setUserCaption(payload.text);
            } else {
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              turnCompleteArrivedRef.current = false;
              if (pendingAiRef.current.trim()) {
                pendingAiRef.current = '';
                setAiCaption('');
              }
              pendingUserRef.current += (pendingUserRef.current ? ' ' : '') + payload.text;
              setUserCaption(pendingUserRef.current);
            }
          } else if (payload.type === 'output_transcript' && payload.text) {
            if (isStaleCascadeTurn) return;
            if (turnCompleteArrivedRef.current) {
              turnCompleteArrivedRef.current = false;
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              pendingAiRef.current = '';
              setAiCaption('');
            }
            if (sessionModeRef.current !== 'cascade' && sessionModeRef.current !== 'cartesia_agent') {
              pendingUserRef.current = '';
            }
            pendingAiRef.current += payload.text;
            if (aiAudioStartedForTurnRef.current) {
              setAiCaption(pendingAiRef.current);
            }
          } else if (payload.type === 'interrupted') {
            stopPlaybackQueue();
            turnCompleteArrivedRef.current = false;
            pendingAiRef.current = '';
            setAiCaption('');
            setConnState(isMutedRef.current ? 'muted' : 'listening');
            setStatusMessage('শুনছি... বাংলায় কথা বলুন');
          } else if (payload.type === 'tool_status') {
            if (isStaleCascadeTurn) return;
            const label = CUSTOMER_TOOL_LABELS[payload.tool] || 'তথ্য দেখা হচ্ছে...';
            if (payload.status === 'running') {
              setToolActivity(label);
            } else {
              setTimeout(() => {
                if (mountedRef.current) setToolActivity(null);
              }, 2200);
            }
          } else if (payload.type === 'order_confirmed' && payload.order) {
            if (isStaleCascadeTurn) return;
            setConfirmedOrderCard(payload.order);
          } else if (payload.type === 'turn_complete') {
            if (isStaleCascadeTurn) return;
            turnCompleteArrivedRef.current = true;
            if (activeSourcesRef.current.size === 0) {
              if (playbackWatchdogRef.current) {
                clearTimeout(playbackWatchdogRef.current);
                playbackWatchdogRef.current = null;
              }
              if (playbackTurnActiveRef.current) {
                agentSpeechEndAtRef.current = performance.now();
              }
              playbackTurnActiveRef.current = false;
              turnCompleteArrivedRef.current = false;
              aiAudioStartedForTurnRef.current = false;
              onTurnsCompleted?.();
              if (isMutedRef.current) {
                setConnState('muted');
                setStatusMessage('মাইক্রোফোন মিউট করা আছে');
              } else {
                setConnState((prev) => (prev === 'speaking' ? 'listening' : prev));
                setStatusMessage('শুনছি... বাংলায় কথা বলুন');
              }
            }
          } else if (payload.type === 'error') {
            setConnState('error');
            setErrorDetail(payload.message || 'ভয়েস কলে সমস্যা হয়েছে। দয়া করে আবার চেষ্টা করুন।');
            setStatusMessage('সংযোগ বিচ্ছিন্ন হয়েছে');
          } else if (payload.type === 'closed') {
            if (connStateRef.current !== 'error') {
              setConnState('closed');
              setStatusMessage('ভয়েস কল শেষ হয়েছে');
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        setConnState('error');
        setErrorDetail('সার্ভারের সাথে ভয়েস কানেকশন স্থাপন করা যায়নি। আবার চেষ্টা করুন।');
        setStatusMessage('সংযোগ ব্যর্থ হয়েছে');
      };

      ws.onclose = (ev) => {
        if (!mountedRef.current) return;
        if (connStateRef.current !== 'error' && ev.code !== 1000 && ev.code !== 1005) {
          setConnState('error');
          setErrorDetail(ev.reason || 'ভয়েস কানেকশন বিচ্ছিন্ন হয়ে গেছে। Reconnect-এ ক্লিক করুন।');
        }
      };
    } catch (err: any) {
      if (!mountedRef.current) return;
      setConnState('error');
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setErrorDetail(
        isDenied
          ? 'মাইক্রোফোন পারমিশন ব্লক করা আছে! ব্রাউজার থেকে Microphone Allow করে Reconnect করুন।'
          : err?.message || 'মাইক্রোফোন চালু করা যায়নি।'
      );
      setStatusMessage('মাইক্রোফোন ত্রুটি');
    }
  }, [cleanupSession, clearCaptionTimers, onTurnsCompleted, schedulePcm24kAudio, sessionId, stopPlaybackQueue]);

  useEffect(() => {
    if (!isOpen) return;
    mountedRef.current = true;
    setElapsedSeconds(0);
    setConfirmedOrderCard(null);
    startLiveSession(selectedPersona);

    return () => {
      mountedRef.current = false;
      cleanupSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || connState === 'error' || connState === 'closed') return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, connState]);

  // 60fps Warm Amber Gift Ghor Customer Care Live Orb Visualizer
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;
    const freqData = new Uint8Array(64);
    let smoothEnergy = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 240;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const state = connStateRef.current;

      let aiEnergy = 0;
      if (analyserRef.current && activeSourcesRef.current.size > 0) {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 24; i++) sum += freqData[i];
        aiEnergy = Math.min(1, sum / (24 * 170));
      }

      const targetEnergy =
        state === 'speaking'
          ? Math.max(0.24, aiEnergy)
          : state === 'listening'
            ? Math.max(0.06, micLevelRef.current)
            : state === 'connecting'
              ? 0.14
              : 0.02;

      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;
      phase += state === 'speaking' ? 0.055 : state === 'connecting' ? 0.04 : 0.024;

      const baseRadius = 50 + smoothEnergy * 19;

      const haloGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.3, cx, cy, baseRadius * 1.9);
      if (state === 'error') {
        haloGrad.addColorStop(0, 'rgba(244, 63, 94, 0.35)');
        haloGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      } else if (state === 'speaking') {
        haloGrad.addColorStop(0, 'rgba(236, 165, 72, 0.58)');
        haloGrad.addColorStop(0.5, 'rgba(251, 146, 60, 0.25)');
        haloGrad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      } else if (state === 'muted') {
        haloGrad.addColorStop(0, 'rgba(100, 116, 139, 0.25)');
        haloGrad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
        haloGrad.addColorStop(0.55, 'rgba(236, 165, 72, 0.18)');
        haloGrad.addColorStop(1, 'rgba(9, 12, 18, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      const ringCount = state === 'muted' || state === 'error' ? 1 : 3;
      for (let r = 0; r < ringCount; r++) {
        ctx.beginPath();
        const points = 64;
        const ringBase = baseRadius + r * 9;
        const amp = (3.5 + smoothEnergy * 15) * (1 - r * 0.22);
        for (let i = 0; i <= points; i++) {
          const theta = (i / points) * Math.PI * 2;
          const wave =
            Math.sin(theta * 3 + phase * (1.2 + r * 0.35)) * amp * 0.55 +
            Math.cos(theta * 5 - phase * (0.9 + r * 0.25)) * amp * 0.45;
          const rad = ringBase + wave;
          const x = cx + Math.cos(theta) * rad;
          const y = cy + Math.sin(theta) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        if (state === 'error') {
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
        } else if (state === 'muted') {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        } else if (state === 'speaking') {
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.7 - r * 0.18})`;
        } else {
          ctx.strokeStyle = `rgba(236, 165, 72, ${0.65 - r * 0.18})`;
        }
        ctx.lineWidth = r === 0 ? 2 : 1.2;
        ctx.stroke();
      }

      const orbGrad = ctx.createLinearGradient(
        cx - baseRadius,
        cy - baseRadius,
        cx + baseRadius,
        cy + baseRadius
      );
      if (state === 'error') {
        orbGrad.addColorStop(0, '#f43f5e');
        orbGrad.addColorStop(1, '#9f1239');
      } else if (state === 'muted') {
        orbGrad.addColorStop(0, '#475569');
        orbGrad.addColorStop(1, '#1e293b');
      } else if (state === 'speaking') {
        orbGrad.addColorStop(0, '#fde68a');
        orbGrad.addColorStop(0.5, '#ECA548');
        orbGrad.addColorStop(1, '#d97706');
      } else {
        orbGrad.addColorStop(0, '#fbbf24');
        orbGrad.addColorStop(0.55, '#ECA548');
        orbGrad.addColorStop(1, '#b45309');
      }

      ctx.beginPath();
      const corePoints = 60;
      for (let i = 0; i <= corePoints; i++) {
        const theta = (i / corePoints) * Math.PI * 2;
        const wobble =
          state === 'muted' || state === 'error'
            ? 0
            : Math.sin(theta * 4 + phase * 1.4) * (2 + smoothEnergy * 6.5);
        const rad = baseRadius * 0.84 + wobble;
        const x = cx + Math.cos(theta) * rad;
        const y = cy + Math.sin(theta) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = orbGrad;
      ctx.fill();

      const specGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.25,
        cy - baseRadius * 0.28,
        3,
        cx,
        cy,
        baseRadius * 0.85
      );
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
      specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = specGrad;
      ctx.fill();

      ctx.restore();
      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [isOpen]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (nextMuted) {
      if (sessionModeRef.current === 'cascade' && adaptiveVadRef.current.getIsSpeaking()) {
        try {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'speech_end' }));
          }
        } catch {}
      }
      adaptiveVadRef.current.reset();
      setConnState((prev) => (prev === 'speaking' ? prev : 'muted'));
      setStatusMessage('মাইক্রোফোন মিউট করা আছে');
    } else if (connStateRef.current === 'muted') {
      adaptiveVadRef.current.reset();
      setConnState('listening');
      setStatusMessage('শুনছি... বাংলায় কথা বলুন');
    }
  };

  const handlePersonaChange = (persona: CustomerPersonaId) => {
    setSelectedPersona(persona);
    startLiveSession(persona);
  };

  const handleEndLive = () => {
    cleanupSession();
    onTurnsCompleted?.();
    onClose();
  };

  if (!isOpen) return null;

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');
  const activePersonaMeta = CUSTOMER_PERSONAS.find((p) => p.id === selectedPersona) || CUSTOMER_PERSONAS[0];

  return (
    <div
      className={`${
        embedded ? 'absolute inset-0 z-40 rounded-3xl' : 'fixed inset-0 z-50'
      } flex flex-col justify-between bg-[#090C12] text-slate-100 select-none overflow-hidden`}
      role="dialog"
      aria-modal="true"
      aria-label="Gift Ghor Live Customer Care"
    >
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          connState === 'speaking'
            ? 'opacity-100 bg-[radial-gradient(circle_at_50%_45%,rgba(236,165,72,0.18),transparent_62%)]'
            : 'opacity-80 bg-[radial-gradient(circle_at_50%_45%,rgba(217,119,6,0.12),transparent_60%)]'
        }`}
      />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/10">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-[#ECA548] animate-pulse shrink-0" />
            <span className="text-sm font-bold tracking-tight text-white">
              Customer Support
            </span>
            <span className="text-[11px] text-amber-300/90 tabular-nums font-mono">
              {mins}:{secs}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate whitespace-nowrap mt-0.5">
            {activePersonaMeta.displayName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1 shrink-0">
            <Volume2 className="w-3 h-3 text-[#ECA548] shrink-0" />
            <select
              aria-label="Select Customer Care Persona"
              value={selectedPersona}
              onChange={(e) => handlePersonaChange(e.target.value as CustomerPersonaId)}
              className="bg-transparent text-[11px] font-medium text-slate-100 focus:outline-none cursor-pointer max-w-[144px] truncate"
            >
              {CUSTOMER_PERSONAS.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleEndLive}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title="কল শেষ করুন"
            aria-label="Close Live Customer Care"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Reactive Orb + Status + Captions + Confirmed Order Card */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-3 min-h-0 overflow-y-auto">
        <div className="relative flex items-center justify-center shrink-0">
          <canvas
            ref={canvasRef}
            className="w-[190px] h-[190px] sm:w-[220px] sm:h-[220px]"
          />
        </div>

        <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-100 tracking-wide text-center">
          {statusMessage}
        </p>

        {isAudioBlocked && (
          <button
            type="button"
            onClick={() => {
              outputCtxRef.current
                ?.resume()
                .then(() => {
                  setIsAudioBlocked(false);
                  if (activeSourcesRef.current.size > 0) {
                    aiAudioStartedForTurnRef.current = true;
                    if (pendingAiRef.current.trim()) {
                      setAiCaption(pendingAiRef.current);
                    }
                  }
                })
                .catch(() => {});
            }}
            className="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer animate-pulse"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>🔊 ভয়েস শুনতে এখানে ট্যাপ করুন</span>
          </button>
        )}

        {toolActivity && (
          <p className="mt-1.5 text-[11px] font-semibold text-[#ECA548] bg-[#ECA548]/10 border border-[#ECA548]/30 px-2.5 py-0.5 rounded-md text-center">
            {toolActivity}
          </p>
        )}

        {confirmedOrderCard && (
          <button
            type="button"
            onClick={() => onOrderConfirmed?.(confirmedOrderCard)}
            className="mt-3 max-w-xs w-full bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-200 truncate">
                  অর্ডার কনফার্মড #{confirmedOrderCard.orderNumber}
                </p>
                <p className="text-[10.5px] text-emerald-300/80 truncate">
                  {confirmedOrderCard.productName} · ৳{confirmedOrderCard.totalAmount} (COD)
                </p>
              </div>
            </div>
            <span className="text-[10.5px] font-bold bg-emerald-500 text-slate-950 px-2 py-1 rounded-lg flex items-center gap-1 shrink-0">
              <Receipt className="w-3 h-3" />
              রিসিট
            </span>
          </button>
        )}

        {errorDetail && (
          <div className="mt-3 max-w-xs w-full bg-rose-950/75 border border-rose-500/40 rounded-xl p-3 flex flex-col items-center gap-2 text-center">
            <div className="flex items-center gap-2 text-rose-200 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorDetail}</span>
            </div>
            <button
              type="button"
              onClick={() => startLiveSession(selectedPersona)}
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>আবার চেষ্টা করুন</span>
            </button>
          </div>
        )}

        {showCaptions && !errorDetail && (userCaption || aiCaption) && (
          <div className="mt-3 max-w-xs w-full space-y-1.5 text-center px-2 max-h-24 overflow-y-auto">
            {userCaption && (
              <p className="text-[11px] text-amber-200/90 leading-relaxed">
                <span className="font-semibold text-amber-300">আপনি: </span>
                {userCaption}
              </p>
            )}
            {aiCaption && (
              <p className="text-xs text-slate-100 leading-relaxed">
                {aiCaption}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Bottom Dock */}
      <footer className="relative z-10 pb-5 pt-3 px-4 flex items-center justify-center gap-5 border-t border-white/5">
        <button
          type="button"
          onClick={() => setShowCaptions((prev) => !prev)}
          className={`w-11 h-11 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            showCaptions
              ? 'bg-white/15 border-white/25 text-white'
              : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
          }`}
          title={showCaptions ? 'সাবটাইটেল লুকান' : 'সাবটাইটেল দেখান'}
          aria-label="Toggle Captions"
        >
          <Subtitles className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
            isMuted
              ? 'bg-[#ECA548] hover:bg-amber-400 text-slate-950'
              : 'bg-white text-slate-950 hover:bg-slate-200'
          }`}
          title={isMuted ? 'মাইক অন করুন' : 'মাইক মিউট করুন'}
          aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={handleEndLive}
          className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
          title="কল শেষ করুন"
          aria-label="End Live Call"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </footer>
    </div>
  );
};
