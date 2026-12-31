export interface SpeechStreamCallbacks {
  onOpen?: () => void;
  onPartial?: (transcript: string) => void;
  onFinal?: (transcript: string) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

export interface SttTokenResponse {
  provider: 'assemblyai' | 'gradium';
  token?: string;
  wsUrl: string;
  expiresInSeconds?: number;
}

export class SpeechStream {
  private ws: WebSocket | null = null;
  private provider: 'assemblyai' | 'gradium' = 'assemblyai';
  private latestPartial = '';
  private finalized = false;

  get isOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  async connect(
    tokenInfo: SttTokenResponse,
    sampleRate = 16000,
    callbacks: SpeechStreamCallbacks = {},
  ): Promise<void> {
    this.close();
    this.provider = tokenInfo.provider;
    this.latestPartial = '';
    this.finalized = false;

    const url =
      tokenInfo.provider === 'assemblyai' && tokenInfo.token
        ? `${tokenInfo.wsUrl}?token=${encodeURIComponent(tokenInfo.token)}&sample_rate=${sampleRate}&encoding=pcm_s16le&speech_model=assemblyai-stt-3-7-realtime-agent`
        : tokenInfo.wsUrl;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      let opened = false;
      const timeout = window.setTimeout(() => {
        if (!opened) {
          ws.close();
          reject(new Error('STT WebSocket connection timed out'));
        }
      }, 8000);

      ws.onopen = () => {
        opened = true;
        window.clearTimeout(timeout);
        if (this.provider === 'gradium') {
          ws.send(
            JSON.stringify({
              type: 'setup',
              model_name: 'default',
              input_format: 'pcm',
            }),
          );
        }
        callbacks.onOpen?.();
        resolve();
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        try {
          const msg = JSON.parse(event.data) as Record<string, unknown>;
          if (this.provider === 'assemblyai') {
            if (msg.type === 'Turn') {
              const text = typeof msg.transcript === 'string' ? msg.transcript.trim() : '';
              if (text) {
                this.latestPartial = text;
                if (msg.end_of_turn === true) {
                  this.finalized = true;
                  callbacks.onFinal?.(text);
                } else {
                  callbacks.onPartial?.(text);
                }
              }
            } else if (msg.error) {
              callbacks.onError?.(new Error(String(msg.error)));
            }
          } else {
            // Gradium messages
            if (msg.type === 'text' && typeof msg.text === 'string') {
              const text = msg.text.trim();
              if (text) {
                this.latestPartial = text;
                callbacks.onPartial?.(text);
              }
            } else if (msg.type === 'end_text' && this.latestPartial) {
              this.finalized = true;
              callbacks.onFinal?.(this.latestPartial);
            }
          }
        } catch {
          // Ignore malformed server frame
        }
      };

      ws.onerror = () => {
        const err = new Error('STT WebSocket connection error');
        if (!opened) {
          window.clearTimeout(timeout);
          reject(err);
        } else {
          callbacks.onError?.(err);
        }
      };

      ws.onclose = () => {
        window.clearTimeout(timeout);
        callbacks.onClose?.();
      };
    });
  }

  sendAudio(pcmBuffer: ArrayBuffer): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(pcmBuffer);
    }
  }

  terminate(): string {
    const fallbackText = !this.finalized ? this.latestPartial : '';
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(
          JSON.stringify(
            this.provider === 'assemblyai' ? { type: 'Terminate' } : { type: 'end_of_stream' },
          ),
        );
      } catch {
        // Ignore send errors on closing socket
      }
    }
    this.close();
    return fallbackText;
  }

  close(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
