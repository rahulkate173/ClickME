import { AudioCapture } from './audio-capture.js';
import { SpeechRecognition } from './speech-recognition.js';
import { SpeechStream, type SttTokenResponse } from './speech-stream.js';
import { TtsPlayer } from './tts-player.js';

export interface VoiceSessionConfig {
  proxyUrl: string;
  authToken?: string;
  voiceId?: string;
  sttProvider?: 'assemblyai' | 'gradium';
  assemblyaiApiKey?: string;
  gradiumApiKey?: string;
  elevenlabsApiKey?: string;
  sttMode?: 'streaming' | 'fallback';
  onPartialTranscript?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  onAudioLevel?: (level: number, bars: number[]) => void;
  onError?: (error: Error) => void;
}

export class VoiceSession {
  private readonly capture = new AudioCapture();
  private readonly stream = new SpeechStream();
  private readonly fallbackStt = new SpeechRecognition();
  private readonly tts = new TtsPlayer();
  private activeConfig: VoiceSessionConfig | null = null;
  private isListening = false;
  private emittedFinal = false;

  async startListening(config: VoiceSessionConfig): Promise<void> {
    this.stopListeningSync();
    this.activeConfig = config;
    this.emittedFinal = false;
    this.isListening = true;

    const useStreaming = config.sttMode !== 'fallback';
    let streamingConnected = false;

    if (useStreaming) {
      try {
        const tokenInfo = await this.fetchSttToken(config);
        await this.stream.connect(tokenInfo, 16000, {
          onPartial: (text) => config.onPartialTranscript?.(text),
          onFinal: (text) => {
            if (!this.emittedFinal && text) {
              this.emittedFinal = true;
              config.onFinalTranscript?.(text);
            }
          },
          onError: (err) => config.onError?.(err),
        });
        streamingConnected = true;
      } catch (err) {
        config.onError?.(
          err instanceof Error
            ? new Error(`Streaming unavailable, using fallback STT: ${err.message}`)
            : new Error('Streaming unavailable, using fallback STT'),
        );
      }
    }

    await this.capture.start({
      targetSampleRate: 16000,
      onPcmChunk: (buf) => {
        if (streamingConnected && this.stream.isOpen) {
          this.stream.sendAudio(buf);
        }
      },
      onLevel: config.onAudioLevel,
    });
  }

  async stopListening(): Promise<string> {
    if (!this.isListening) return '';
    this.isListening = false;

    const config = this.activeConfig;
    const blob = await this.capture.stop();
    const partialFallback = this.stream.terminate();

    if (this.emittedFinal) {
      return '';
    }

    if (partialFallback.trim()) {
      this.emittedFinal = true;
      config?.onFinalTranscript?.(partialFallback.trim());
      return partialFallback.trim();
    }

    if (blob && blob.size > 0 && config) {
      const text = await this.fallbackStt.transcribeBlob(blob, {
        proxyUrl: config.proxyUrl,
        authToken: config.authToken,
        assemblyaiApiKey: config.assemblyaiApiKey,
      });
      if (text) {
        this.emittedFinal = true;
        config.onFinalTranscript?.(text);
      }
      return text;
    }

    return '';
  }

  stopListeningSync(): void {
    this.isListening = false;
    this.stream.close();
    void this.capture.stop();
  }

  async speak(
    text: string,
    config: Pick<VoiceSessionConfig, 'proxyUrl' | 'authToken' | 'voiceId' | 'elevenlabsApiKey'>,
    callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: (err: Error) => void },
  ): Promise<void> {
    await this.tts.speak(text, {
      proxyUrl: config.proxyUrl,
      authToken: config.authToken,
      elevenlabsApiKey: config.elevenlabsApiKey,
      voiceId: config.voiceId,
      onStart: callbacks?.onStart,
      onEnd: callbacks?.onEnd,
      onError: callbacks?.onError,
    });
  }

  stopSpeaking(): void {
    this.tts.stop();
  }

  emergencyStop(): void {
    this.stopListeningSync();
    this.stopSpeaking();
  }

  private async fetchSttToken(config: VoiceSessionConfig): Promise<SttTokenResponse> {
    const base = config.proxyUrl.replace(/\/+$/, '');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.authToken) {
      headers['X-ClickME-Token'] = config.authToken;
    }
    if (config.sttProvider) {
      headers['X-STT-Provider'] = config.sttProvider;
    }
    if (config.assemblyaiApiKey) {
      headers['X-AssemblyAI-Key'] = config.assemblyaiApiKey;
    }
    if (config.gradiumApiKey) {
      headers['X-Gradium-Key'] = config.gradiumApiKey;
    }

    const response = await fetch(`${base}/api/stt/token`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ sampleRate: 16000, expiresInSeconds: 120 }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Token endpoint returned ${response.status}: ${errText}`);
    }

    const data = (await response.json()) as SttTokenResponse;
    if (data.provider === 'gradium' && data.wsUrl.startsWith('/')) {
      const wsBase = base.replace(/^http/i, 'ws');
      data.wsUrl = `${wsBase}${data.wsUrl}`;
    }
    return data;
  }
}
