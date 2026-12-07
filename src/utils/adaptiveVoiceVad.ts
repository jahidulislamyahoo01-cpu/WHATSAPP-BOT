export interface AdaptiveVadCallbacks {
  onSpeechStart: (prerollFrames: string[]) => void;
  onSpeechAudio: (base64Frame: string) => void;
  onSpeechEnd: () => void;
  onBargeIn: (prerollFrames: string[]) => void;
}

export interface AdaptiveVadOptions {
  prerollMaxMs?: number; // ~260ms rolling pre-roll so opening Bangla consonants never clip
  onsetMsRequired?: number; // ~55ms active voice when idle (2 frames @ 32ms)
  bargeInMsRequired?: number; // ~120ms sustained speech when agent is speaking
  silenceMsToEnd?: number; // ~250ms tail silence for snappy end-of-turn (~8 frames @ 32ms)
  minSpeechMs?: number; // ~140ms minimum valid utterance
  maxUtteranceMs?: number; // 14400ms (~14.4s) hard safety cap
}

/**
 * Adaptive Time-Calibrated Noise-Floor Voice Activity Detector (sample-rate & frame-size independent).
 * - Measures elapsed milliseconds (`frameMs`) accurately across 16kHz/48kHz AudioWorklet or ScriptProcessor fallback
 * - Dynamically tracks ambient noise floor during silence (resistant to fans/street noise)
 * - Maintains a pre-roll buffer so initial Bangla consonants are never clipped
 * - Uses stricter threshold & sustain duration during agent playback to prevent speaker echo triggers
 */
export class AdaptiveVoiceVad {
  private readonly prerollMaxMs: number;
  private readonly onsetMsRequired: number;
  private readonly bargeInMsRequired: number;
  private readonly silenceMsToEnd: number;
  private readonly minSpeechMs: number;
  private readonly maxUtteranceMs: number;

  private noiseFloorRms = 0.008;
  private prerollQueue: Array<{ frame: string; ms: number }> = [];
  private prerollTotalMs = 0;
  private isSpeaking = false;
  private onsetMs = 0;
  private bargeInMs = 0;
  private silenceMs = 0;
  private speechMs = 0;
  private totalActiveMs = 0;

  constructor(options: AdaptiveVadOptions = {}) {
    this.prerollMaxMs = options.prerollMaxMs ?? 260;
    this.onsetMsRequired = options.onsetMsRequired ?? 55;
    this.bargeInMsRequired = options.bargeInMsRequired ?? 120;
    this.silenceMsToEnd = options.silenceMsToEnd ?? 250;
    this.minSpeechMs = options.minSpeechMs ?? 140;
    this.maxUtteranceMs = options.maxUtteranceMs ?? 14400;
  }

  reset() {
    this.prerollQueue = [];
    this.prerollTotalMs = 0;
    this.isSpeaking = false;
    this.onsetMs = 0;
    this.bargeInMs = 0;
    this.silenceMs = 0;
    this.speechMs = 0;
    this.totalActiveMs = 0;
  }

  getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  processFrame(
    base64Pcm16k: string,
    rms: number,
    isAgentSpeaking: boolean,
    callbacks: AdaptiveVadCallbacks,
    frameMs: number = 32
  ) {
    const dtMs = Number.isFinite(frameMs) && frameMs > 0 ? Math.min(200, Math.max(8, frameMs)) : 32;

    if (!this.isSpeaking) {
      // Maintain rolling pre-roll buffer capped cleanly by milliseconds
      this.prerollQueue.push({ frame: base64Pcm16k, ms: dtMs });
      this.prerollTotalMs += dtMs;
      while (this.prerollQueue.length > 1 && this.prerollTotalMs > this.prerollMaxMs) {
        const dropped = this.prerollQueue.shift();
        if (dropped) this.prerollTotalMs -= dropped.ms;
      }

      if (isAgentSpeaking) {
        // Higher sustained threshold during playback to prevent speaker echo false triggers
        const bargeThreshold = Math.max(0.045, this.noiseFloorRms * 4.8);
        if (rms > bargeThreshold) {
          this.bargeInMs += dtMs;
          if (this.bargeInMs >= this.bargeInMsRequired) {
            this.isSpeaking = true;
            this.bargeInMs = 0;
            this.onsetMs = 0;
            this.silenceMs = 0;
            this.speechMs = this.prerollTotalMs;
            this.totalActiveMs = this.prerollTotalMs;
            const preroll = this.prerollQueue.map((item) => item.frame);
            this.prerollQueue = [];
            this.prerollTotalMs = 0;
            callbacks.onBargeIn(preroll);
          }
        } else {
          this.bargeInMs = Math.max(0, this.bargeInMs - dtMs);
        }
        return;
      }

      // Idle listening state: calibrate ambient noise floor slowly when quiet
      const startThreshold = Math.max(0.015, this.noiseFloorRms * 2.4);
      if (rms < this.noiseFloorRms * 2.0) {
        const clamped = Math.min(0.045, Math.max(0.004, rms));
        this.noiseFloorRms = this.noiseFloorRms * 0.94 + clamped * 0.06;
      }

      if (rms > startThreshold) {
        this.onsetMs += dtMs;
        if (this.onsetMs >= this.onsetMsRequired) {
          this.isSpeaking = true;
          this.onsetMs = 0;
          this.bargeInMs = 0;
          this.silenceMs = 0;
          this.speechMs = this.prerollTotalMs;
          this.totalActiveMs = this.prerollTotalMs;
          const preroll = this.prerollQueue.map((item) => item.frame);
          this.prerollQueue = [];
          this.prerollTotalMs = 0;
          callbacks.onSpeechStart(preroll);
        }
      } else {
        this.onsetMs = 0;
      }
      return;
    }

    // Active speaking state: stream every frame immediately so server holds full audio in RAM
    callbacks.onSpeechAudio(base64Pcm16k);
    this.totalActiveMs += dtMs;

    const continueThreshold = Math.max(0.012, this.noiseFloorRms * 1.9);
    if (rms >= continueThreshold) {
      this.speechMs += dtMs;
      this.silenceMs = 0;
    } else {
      this.silenceMs += dtMs;
    }

    if (this.silenceMs >= this.silenceMsToEnd || this.totalActiveMs >= this.maxUtteranceMs) {
      const hadValidSpeech = this.speechMs >= this.minSpeechMs;
      this.isSpeaking = false;
      this.onsetMs = 0;
      this.bargeInMs = 0;
      this.silenceMs = 0;
      this.speechMs = 0;
      this.totalActiveMs = 0;
      this.prerollQueue = [];
      this.prerollTotalMs = 0;
      if (hadValidSpeech) {
        callbacks.onSpeechEnd();
      }
    }
  }
}
