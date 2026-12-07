import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, PhoneOff, Subtitles, RefreshCw, Volume2, AlertCircle, X, Sparkles } from 'lucide-react';
import { AdaptiveVoiceVad } from '../utils/adaptiveVoiceVad';

export interface LiveTranscriptTurn {
  id: string;
  sender: 'user' | 'model';
  text: string;
}

interface GeminiLiveOverlayProps {
  isOpen: boolean;
  authToken?: string | null;
  onClose: () => void;
  onTurnsCompleted?: (turns: LiveTranscriptTurn[]) => void;
  onDataMutated?: () => void;
}

const LIVE_TOOL_LABELS: Record<string, string> = {
  get_admin_dashboard_overview: 'ড্যাশবোর্ড দেখছে',
  list_or_search_orders: 'অর্ডার তালিকা দেখছে',
  create_order: 'নতুন অর্ডার এন্ট্রি করছে',
  update_order: 'অর্ডার আপডেট করছে',
  delete_order: 'অর্ডার ডিলিট করছে',
  list_or_search_products: 'প্রোডাক্ট ও স্টক দেখছে',
  create_or_update_product: 'প্রোডাক্ট/স্টক আপডেট করছে',
  delete_product: 'প্রোডাক্ট ডিলিট করছে',
  list_or_search_chats: 'কাস্টমার চ্যাট দেখছে',
  manage_chat_session: 'কাস্টমার চ্যাটে রিপ্লাই/আপডেট দিচ্ছে',
  manage_faqs: 'FAQ আপডেট করছে',
  get_or_update_settings: 'স্টোর সেটিংস আপডেট করছে',
  get_analytics_and_system_health: 'অ্যানালিটিক্স ও রিপোর্ট দেখছে',
  steadfast_courier_action: 'Steadfast কুরিয়ার আপডেট করছে',
};

type LiveVoiceName = 'Zephyr' | 'Aoede' | 'Kore' | 'Puck' | 'Fenrir' | 'Charon';
type ConnectionState = 'connecting' | 'listening' | 'speaking' | 'muted' | 'error' | 'closed';

const LIVE_VOICES: { id: LiveVoiceName; label: string }[] = [
  { id: 'Zephyr', label: 'তানহা · Zephyr (Female)' },
  { id: 'Aoede', label: 'নাবিলা · Aoede (Female)' },
  { id: 'Kore', label: 'সারা · Kore (Female)' },
  { id: 'Puck', label: 'Puck (Male Upbeat)' },
  { id: 'Charon', label: 'Charon (Male Calm)' },
  { id: 'Fenrir', label: 'Fenrir (Male Deep)' },
];

// Inline AudioWorklet source for 16kHz PCM chunk capture (~32ms per packet = 512 samples)
const WORKLET_PROCESSOR_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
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
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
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

export const GeminiLiveOverlay: React.FC<GeminiLiveOverlayProps> = ({
  isOpen,
  authToken,
  onClose,
  onTurnsCompleted,
  onDataMutated,
}) => {
  const [selectedVoice, setSelectedVoice] = useState<LiveVoiceName>('Zephyr');
  const [selectedEngine, setSelectedEngine] = useState<'cartesia' | 'auto' | 'gemini'>('auto');
  const [connectedEngine, setConnectedEngine] = useState<string>('gemini');
  const [connState, setConnState] = useState<ConnectionState>('connecting');
  const [statusMessage, setStatusMessage] = useState<string>('কল কানেক্ট হচ্ছে...');
  const [toolActivity, setToolActivity] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [userCaption, setUserCaption] = useState<string>('');
  const [aiCaption, setAiCaption] = useState<string>('');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Refs for callbacks / animation loop without stale closures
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
  const aiLevelRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const sessionTurnsRef = useRef<LiveTranscriptTurn[]>([]);
  const pendingUserTextRef = useRef<string>('');
  const pendingAiTextRef = useRef<string>('');
  const activeTurnDisplayTextRef = useRef<string>('');
  const aiAudioStartedForTurnRef = useRef<boolean>(false);
  const turnCompleteArrivedRef = useRef<boolean>(false);
  const captionRevealTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const sessionModeRef = useRef<'live' | 'cascade'>('live');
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

  const flushPendingTurn = useCallback((sender: 'user' | 'model') => {
    if (sender === 'user') {
      const txt = pendingUserTextRef.current.trim();
      if (txt) {
        sessionTurnsRef.current.push({
          id: `live-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'user',
          text: txt,
        });
        pendingUserTextRef.current = '';
      }
    } else {
      const txt = pendingAiTextRef.current.trim();
      if (txt) {
        sessionTurnsRef.current.push({
          id: `live-m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'model',
          text: txt,
        });
        pendingAiTextRef.current = '';
      }
    }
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
        // ignore already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    aiLevelRef.current = 0;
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
    aiLevelRef.current = 0;
    turnCompleteArrivedRef.current = false;
    activeTurnIdRef.current = null;
    playbackTurnActiveRef.current = false;
    agentSpeechEndAtRef.current = 0;
    activeTurnDisplayTextRef.current = '';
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
          if (mountedRef.current && activeSourcesRef.current.size > 0) {
            aiAudioStartedForTurnRef.current = true;
            if (activeTurnDisplayTextRef.current.trim()) {
              setAiCaption(activeTurnDisplayTextRef.current);
            }
          }
        })
        .catch(() => {});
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
    setStatusMessage('কথা বলছে...');

    // Never reveal AI caption text before voice audio actually starts playing in speaker hardware
    if (!aiAudioStartedForTurnRef.current && captionRevealTimersRef.current.size === 0) {
      const revealDelayMs = Math.max(15, Math.round((scheduledStartTime - now) * 1000) + 15);
      const revealTimer = setTimeout(() => {
        captionRevealTimersRef.current.delete(revealTimer);
        if (!mountedRef.current) return;
        const ctx = outputCtxRef.current;
        if (!ctx || ctx.state === 'suspended' || activeSourcesRef.current.size === 0) return;
        aiAudioStartedForTurnRef.current = true;
        if (activeTurnDisplayTextRef.current.trim()) {
          setAiCaption(activeTurnDisplayTextRef.current);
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
              setStatusMessage('শুনছি... কথা বলো');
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
        }
        if (isMutedRef.current) {
          setConnState('muted');
          setStatusMessage('মাইক্রোফোন মিউট করা আছে');
        } else {
          setConnState((prev) => (prev === 'speaking' ? 'listening' : prev));
          setStatusMessage('শুনছি... কথা বলো');
        }
      }
    };

    source.start(scheduledStartTime);
    nextStartTimeRef.current += audioBuffer.duration;
  }, []);

  const startLiveSession = useCallback(async (voiceToUse: LiveVoiceName, engineToUse?: 'cartesia' | 'auto' | 'gemini') => {
    const engineParam = engineToUse || selectedEngine;
    cleanupSession();
    setErrorDetail(null);
    setConnState('connecting');
    setStatusMessage('কল কানেক্ট হচ্ছে...');
    setUserCaption('');
    setAiCaption('');
    pendingUserTextRef.current = '';
    pendingAiTextRef.current = '';
    activeTurnDisplayTextRef.current = '';
    aiAudioStartedForTurnRef.current = false;
    turnCompleteArrivedRef.current = false;
    activeTurnIdRef.current = null;
    playbackTurnActiveRef.current = false;
    agentSpeechEndAtRef.current = 0;

    if (!navigator?.mediaDevices?.getUserMedia) {
      setConnState('error');
      setErrorDetail('আপনার ব্রাউজার লাইভ মাইক্রোফোন স্ট্রিমিং সাপোর্ট করে না। দয়া করে Google Chrome ব্যবহার করুন।');
      return;
    }

    let wsTicket = '';
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const ticketRes = await fetch('/api/admin/live-voice/ticket', {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const ticketData = await ticketRes.json();
      if (!ticketRes.ok || !ticketData?.ticket) {
        setConnState('error');
        setErrorDetail('অ্যাডমিন সেশন যাচাই করা যায়নি। অনুগ্রহ করে আবার লগইন করুন।');
        return;
      }
      wsTicket = ticketData.ticket;
    } catch {
      setConnState('error');
      setErrorDetail('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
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

      // 1. Acquire Microphone with Hardware Echo Cancellation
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

      // 2. Resume 16kHz Input AudioContext & 24kHz Output AudioContext
      await inputCtx.resume().catch(() => {});
      await outputCtx.resume().catch(() => {});

      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(outputCtx.destination);
      analyserRef.current = analyser;
      nextStartTimeRef.current = outputCtx.currentTime;

      // 3. Connect WebSocket bridge to server with short-lived single-use ticket
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/api/admin/live-voice?ticket=${encodeURIComponent(wsTicket)}&voice=${encodeURIComponent(voiceToUse)}&engine=${encodeURIComponent(engineParam)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const sendWsJson = (payload: Record<string, any>) => {
        try {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(payload));
          }
        } catch {
          // ignore transient socket send errors
        }
      };

      const handlePcmFrame = (rawSamples: Float32Array) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        if (connStateRef.current === 'connecting' || connStateRef.current === 'error' || connStateRef.current === 'closed') {
          return;
        }

        // Compute RMS for reactive visualizer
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
              flushPendingTurn('model');
              sendWsJson({ type: 'interrupt' });
            } else {
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              turnCompleteArrivedRef.current = false;
              if (pendingAiTextRef.current.trim()) {
                flushPendingTurn('model');
              }
            }
            activeTurnDisplayTextRef.current = '';
            setAiCaption('');
            pendingUserTextRef.current = '';
            setUserCaption('');
            setConnState('listening');
            setStatusMessage('শুনছি... কথা বলো');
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

        sendWsJson({ type: 'audio', data: base64Audio });
      };

      // 4. Attach AudioWorklet (with ScriptProcessor fallback)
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

          const workletNode = new AudioWorkletNode(inputCtx, 'pcm-capture-processor');
          workletNode.port.onmessage = (ev) => {
            if (ev.data instanceof Float32Array) {
              handlePcmFrame(ev.data);
            }
          };
          source.connect(workletNode);
          workletNode.connect(silentGain);
          workletNodeRef.current = workletNode;
          workletAttached = true;
        } catch (workletErr) {
          console.warn('[GeminiLive] AudioWorklet fallback to ScriptProcessor:', workletErr);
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
            setStatusMessage(payload.message || 'সংযুক্ত হচ্ছে...');
          } else if (payload.type === 'ready') {
            sessionModeRef.current = payload.mode === 'cascade' ? 'cascade' : 'live';
            activeTurnIdRef.current = null;
            playbackTurnActiveRef.current = false;
            adaptiveVadRef.current.reset();
            if (payload.engine) {
              setConnectedEngine(payload.engine);
            }
            setConnState(isMutedRef.current ? 'muted' : 'listening');
            setStatusMessage(
              isMutedRef.current
                ? 'মাইক্রোফোন মিউট করা আছে'
                : payload.engine === 'cartesia'
                  ? 'কার্তেশিয়া এআই ভয়েস কানেক্ট হয়েছে! কথা বলো...'
                  : 'কানেক্ট হয়েছে! কথা বলো...'
            );
          } else if (payload.type === 'engine_fallback' && payload.engine) {
            if (sessionModeRef.current === 'cascade' && payload.engine === 'gemini') {
              setConnectedEngine('gemini');
              setSelectedEngine('gemini');
              if (payload.message) setStatusMessage(payload.message);
              startLiveSession(voiceToUse, 'gemini');
              return;
            }
            setConnectedEngine(payload.engine);
            if (payload.message) setStatusMessage(payload.message);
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
            if (pendingAiTextRef.current.trim()) {
              flushPendingTurn('model');
            }
            activeTurnDisplayTextRef.current = '';
            setAiCaption('');
          } else if (payload.type === 'audio' && payload.data) {
            if (isStaleCascadeTurn) return;
            schedulePcm24kAudio(payload.data);
          } else if (payload.type === 'input_transcript' && payload.text) {
            if (sessionModeRef.current === 'cascade' || payload.isBackgroundStt) {
              pendingUserTextRef.current = payload.text;
              setUserCaption(payload.text);
              if (activeTurnDisplayTextRef.current || turnCompleteArrivedRef.current) {
                flushPendingTurn('user');
              }
            } else {
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              turnCompleteArrivedRef.current = false;
              activeTurnDisplayTextRef.current = '';
              // New user speech arrived; flush previous AI turn if any
              if (pendingAiTextRef.current.trim()) {
                flushPendingTurn('model');
              }
              setAiCaption('');
              pendingUserTextRef.current += (pendingUserTextRef.current ? ' ' : '') + payload.text;
              setUserCaption(pendingUserTextRef.current);
            }
          } else if (payload.type === 'output_transcript' && payload.text) {
            if (isStaleCascadeTurn) return;
            if (turnCompleteArrivedRef.current) {
              turnCompleteArrivedRef.current = false;
              clearCaptionTimers();
              aiAudioStartedForTurnRef.current = false;
              activeTurnDisplayTextRef.current = '';
              setAiCaption('');
            }
            if (pendingUserTextRef.current.trim()) {
              flushPendingTurn('user');
            }
            pendingAiTextRef.current += payload.text;
            activeTurnDisplayTextRef.current += payload.text;
            if (aiAudioStartedForTurnRef.current) {
              setAiCaption(activeTurnDisplayTextRef.current);
            }
          } else if (payload.type === 'interrupted') {
            stopPlaybackQueue();
            turnCompleteArrivedRef.current = false;
            activeTurnDisplayTextRef.current = '';
            setAiCaption('');
            flushPendingTurn('model');
            setConnState(isMutedRef.current ? 'muted' : 'listening');
            setStatusMessage('শুনছি... কথা বলো');
          } else if (payload.type === 'tool_status') {
            if (isStaleCascadeTurn) return;
            const label = LIVE_TOOL_LABELS[payload.tool] || payload.tool;
            if (payload.status === 'running') {
              setToolActivity(`⚡ ${label}...`);
            } else if (payload.status === 'done') {
              setToolActivity(payload.mutated ? `✅ আপডেট হয়ে গেছে` : `✅ দেখে নিয়েছি`);
              if (payload.mutated) {
                onDataMutated?.();
              }
              setTimeout(() => {
                if (mountedRef.current) setToolActivity(null);
              }, 3500);
            } else if (payload.status === 'error') {
              setToolActivity(`⚠️ অ্যাকশন ব্যর্থ হয়েছে`);
              setTimeout(() => {
                if (mountedRef.current) setToolActivity(null);
              }, 3500);
            }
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
              if (isMutedRef.current) {
                setConnState('muted');
                setStatusMessage('মাইক্রোফোন মিউট করা আছে');
              } else {
                setConnState((prev) => (prev === 'speaking' ? 'listening' : prev));
                setStatusMessage('শুনছি... কথা বলো');
              }
            }
            flushPendingTurn('user');
            flushPendingTurn('model');
          } else if (payload.type === 'error') {
            setConnState('error');
            setErrorDetail(payload.message || 'Gemini Live সেশনে ত্রুটি হয়েছে।');
            setStatusMessage('সংযোগ বিচ্ছিন্ন হয়েছে');
          } else if (payload.type === 'closed') {
            if (connStateRef.current !== 'error') {
              setConnState('closed');
              setStatusMessage('লাইভ সেশন শেষ হয়েছে');
            }
          }
        } catch (parseErr) {
          console.warn('[GeminiLive] Invalid server message:', parseErr);
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        setConnState('error');
        setErrorDetail('সার্ভারের সাথে WebSocket সংযোগ স্থাপন করা যায়নি। আবার চেষ্টা করুন।');
        setStatusMessage('সংযোগ ব্যর্থ হয়েছে');
      };

      ws.onclose = (ev) => {
        if (!mountedRef.current) return;
        if (connStateRef.current !== 'error' && ev.code !== 1000 && ev.code !== 1005) {
          setConnState('error');
          setErrorDetail(ev.reason || 'লাইভ কানেকশন বিচ্ছিন্ন হয়ে গেছে। Reconnect-এ ক্লিক করুন।');
        }
      };
    } catch (err: any) {
      if (!mountedRef.current) return;
      console.error('[GeminiLive] Mic/Init error:', err);
      setConnState('error');
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setErrorDetail(
        isDenied
          ? 'মাইক্রোফোন পারমিশন ব্লক করা আছে! ব্রাউজারের অ্যাড্রেস বার থেকে Microphone Allow করে Reconnect করুন।'
          : err?.message || 'মাইক্রোফোন বা অডিও সিস্টেম চালু করা যায়নি।'
      );
      setStatusMessage('মাইক্রোফোন ত্রুটি');
    }
  }, [cleanupSession, clearCaptionTimers, flushPendingTurn, schedulePcm24kAudio, stopPlaybackQueue]);

  // Lifecycle when overlay opens/closes
  useEffect(() => {
    if (!isOpen) return;
    mountedRef.current = true;
    sessionTurnsRef.current = [];
    setElapsedSeconds(0);
    startLiveSession(selectedVoice);

    return () => {
      mountedRef.current = false;
      cleanupSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Elapsed timer
  useEffect(() => {
    if (!isOpen || connState === 'error' || connState === 'closed') return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, connState]);

  // 60fps Gemini Live Orb / Waveform Canvas Visualizer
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
      const size = 300;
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

      // Measure live AI audio output energy if speaking
      let aiEnergy = 0;
      if (analyserRef.current && activeSourcesRef.current.size > 0) {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 24; i++) sum += freqData[i];
        aiEnergy = Math.min(1, sum / (24 * 170));
      }
      aiLevelRef.current = aiEnergy;

      const targetEnergy =
        state === 'speaking'
          ? Math.max(0.22, aiEnergy)
          : state === 'listening'
            ? Math.max(0.06, micLevelRef.current)
            : state === 'connecting'
              ? 0.14
              : 0.02;

      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;
      phase += state === 'speaking' ? 0.055 : state === 'connecting' ? 0.04 : 0.024;

      const baseRadius = 64 + smoothEnergy * 24;

      // Ambient outer halo
      const haloGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.35, cx, cy, baseRadius * 1.9);
      if (state === 'error') {
        haloGrad.addColorStop(0, 'rgba(244, 63, 94, 0.35)');
        haloGrad.addColorStop(0.6, 'rgba(225, 29, 72, 0.12)');
        haloGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      } else if (state === 'speaking') {
        haloGrad.addColorStop(0, 'rgba(99, 102, 241, 0.55)');
        haloGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.28)');
        haloGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      } else if (state === 'muted') {
        haloGrad.addColorStop(0, 'rgba(100, 116, 139, 0.25)');
        haloGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(59, 130, 246, 0.48)');
        haloGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.20)');
        haloGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Harmonic reactive wave rings (Gemini Live signature fluid contour)
      const ringCount = state === 'muted' || state === 'error' ? 1 : 3;
      for (let r = 0; r < ringCount; r++) {
        ctx.beginPath();
        const points = 72;
        const ringBase = baseRadius + r * 11;
        const amp = (4 + smoothEnergy * 18) * (1 - r * 0.22);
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
          ctx.strokeStyle = `rgba(129, 140, 248, ${0.65 - r * 0.18})`;
        } else {
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.65 - r * 0.18})`;
        }
        ctx.lineWidth = r === 0 ? 2.2 : 1.3;
        ctx.stroke();
      }

      // Core fluid Gemini orb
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
        orbGrad.addColorStop(0, '#38bdf8');
        orbGrad.addColorStop(0.5, '#6366f1');
        orbGrad.addColorStop(1, '#a855f7');
      } else {
        orbGrad.addColorStop(0, '#60a5fa');
        orbGrad.addColorStop(0.55, '#2563eb');
        orbGrad.addColorStop(1, '#0284c7');
      }

      ctx.beginPath();
      const corePoints = 64;
      for (let i = 0; i <= corePoints; i++) {
        const theta = (i / corePoints) * Math.PI * 2;
        const wobble =
          state === 'muted' || state === 'error'
            ? 0
            : Math.sin(theta * 4 + phase * 1.4) * (2 + smoothEnergy * 8);
        const rad = baseRadius * 0.84 + wobble;
        const x = cx + Math.cos(theta) * rad;
        const y = cy + Math.sin(theta) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = orbGrad;
      ctx.fill();

      // Inner soft specular highlight
      const specGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.25,
        cy - baseRadius * 0.28,
        4,
        cx,
        cy,
        baseRadius * 0.85
      );
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = specGrad;
      ctx.fill();

      ctx.restore();
      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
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
    } else {
      adaptiveVadRef.current.reset();
      if (connStateRef.current === 'muted') {
        setConnState('listening');
        setStatusMessage('শুনছি... কথা বলো');
      }
    }
  };

  const handleVoiceChange = (voice: LiveVoiceName) => {
    setSelectedVoice(voice);
    startLiveSession(voice);
  };

  const handleEndLive = () => {
    flushPendingTurn('user');
    flushPendingTurn('model');
    cleanupSession();
    if (onTurnsCompleted && sessionTurnsRef.current.length > 0) {
      onTurnsCompleted([...sessionTurnsRef.current]);
    }
    onClose();
  };

  if (!isOpen) return null;

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#060913] text-slate-100 select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Gemini Live Voice Assistant"
    >
      {/* Subtle reactive backdrop glow */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          connState === 'speaking'
            ? 'opacity-100 bg-[radial-gradient(circle_at_50%_45%,rgba(99,102,241,0.16),transparent_62%)]'
            : 'opacity-80 bg-[radial-gradient(circle_at_50%_45%,rgba(37,99,235,0.14),transparent_60%)]'
        }`}
      />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/10">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="text-base sm:text-lg font-semibold tracking-tight text-white">
              Live Call
            </span>
            <span className="text-xs text-slate-400 tabular-nums font-mono">
              {mins}:{secs}
            </span>
          </div>
          <p className="text-xs text-slate-400 truncate whitespace-nowrap">
            Gift Ghor · {selectedVoice === 'Aoede' ? 'নাবিলা' : selectedVoice === 'Kore' ? 'সারা' : selectedVoice === 'Zephyr' ? 'তানহা' : selectedVoice}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Cartesia / Gemini Engine Toggle */}
          <button
            type="button"
            onClick={() => {
              const isCurrentlyCartesia = selectedEngine === 'cartesia' || (selectedEngine === 'auto' && connectedEngine === 'cartesia');
              const next = isCurrentlyCartesia ? 'gemini' : 'cartesia';
              setSelectedEngine(next);
              startLiveSession(selectedVoice, next);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
              selectedEngine === 'cartesia' || (selectedEngine === 'auto' && connectedEngine === 'cartesia')
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 shadow-xs'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
            title="ভয়েস ইঞ্জিন সুইচ করুন (কার্তেশিয়া / জেমিনি)"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#ECA548]" />
            <span>{selectedEngine === 'cartesia' || (selectedEngine === 'auto' && connectedEngine === 'cartesia') ? 'Cartesia AI' : 'Gemini Live'}</span>
          </button>

          <label className="sr-only" htmlFor="gemini-live-voice-select">
            Voice
          </label>
          <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 shrink-0">
            <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <select
              id="gemini-live-voice-select"
              value={selectedVoice}
              onChange={(e) => handleVoiceChange(e.target.value as LiveVoiceName)}
              className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer max-w-[115px] sm:max-w-none truncate"
            >
              {LIVE_VOICES.map((v) => (
                <option key={v.id} value={v.id} className="bg-slate-900 text-slate-100">
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleEndLive}
            className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title="Close Live Mode"
            aria-label="Close Live Mode"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Stage: Live Reactive Orb + Status + Streaming Captions */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-4 min-h-0">
        <div className="relative flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-[260px] h-[260px] sm:w-[300px] sm:h-[300px]"
          />
        </div>

        <p className="mt-2 text-sm sm:text-base font-medium text-slate-200 tracking-wide text-center">
          {statusMessage}
        </p>

        {toolActivity && (
          <p className="mt-1.5 text-xs font-medium text-sky-300 tracking-wide text-center">
            {toolActivity}
          </p>
        )}

        {errorDetail && (
          <div className="mt-4 max-w-md w-full bg-rose-950/70 border border-rose-500/40 rounded-xl p-3.5 flex flex-col items-center gap-2.5 text-center">
            <div className="flex items-center gap-2 text-rose-200 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorDetail}</span>
            </div>
            <button
              type="button"
              onClick={() => startLiveSession(selectedVoice)}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>আবার কানেক্ট করুন (Reconnect)</span>
            </button>
          </div>
        )}

        {/* Live Captions Area */}
        {showCaptions && !errorDetail && (userCaption || aiCaption) && (
          <div className="mt-6 max-w-xl w-full space-y-2.5 text-center px-4 max-h-36 overflow-y-auto">
            {userCaption && (
              <p className="text-xs sm:text-sm text-sky-300/90 leading-relaxed">
                <span className="font-semibold text-sky-200">আপনি: </span>
                {userCaption}
              </p>
            )}
            {aiCaption && (
              <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-normal">
                {aiCaption}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Bottom Gemini Live App Control Dock */}
      <footer className="relative z-10 pb-8 pt-4 px-6 flex items-center justify-center gap-6 sm:gap-8">
        {/* Toggle Live Captions */}
        <button
          type="button"
          onClick={() => setShowCaptions((prev) => !prev)}
          className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            showCaptions
              ? 'bg-white/15 border-white/25 text-white'
              : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
          }`}
          title={showCaptions ? 'Hide Captions' : 'Show Captions'}
          aria-label="Toggle Captions"
        >
          <Subtitles className="w-6 h-6" />
        </button>

        {/* Mute / Unmute Mic */}
        <button
          type="button"
          onClick={handleToggleMute}
          className={`w-16 h-16 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
            isMuted
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-white text-slate-950 hover:bg-slate-200'
          }`}
          title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isMuted ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
        </button>

        {/* End Live Session */}
        <button
          type="button"
          onClick={handleEndLive}
          className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
          title="End Live Call"
          aria-label="End Live Call"
        >
          <PhoneOff className="w-7 h-7" />
        </button>
      </footer>
    </div>
  );
};
