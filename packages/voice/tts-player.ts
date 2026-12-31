export interface TtsSpeakOptions {
  proxyUrl: string;
  authToken?: string;
  elevenlabsApiKey?: string;
  voiceId?: string;
  fallbackToBrowserSpeech?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: Error) => void;
}

export class TtsPlayer {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private abortController: AbortController | null = null;

  async speak(text: string, options: TtsSpeakOptions): Promise<void> {
    this.stop();

    const trimmed = text.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    this.abortController = controller;

    const base = options.proxyUrl.replace(/\/+$/, '');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.authToken) {
      headers['X-ClickME-Token'] = options.authToken;
    }
    if (options.elevenlabsApiKey) {
      headers['X-ElevenLabs-Key'] = options.elevenlabsApiKey;
    }

    try {
      const response = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: trimmed,
          ...(options.voiceId ? { voiceId: options.voiceId } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = `TTS request failed (${response.status})`;
        try {
          const raw = await response.text();
          const parsed = JSON.parse(raw) as { error?: string };
          message = parsed.error ? parsed.error : `${message}: ${raw}`;
        } catch {
          // Keep default message
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      this.objectUrl = url;
      const audio = new Audio(url);
      this.audio = audio;

      await new Promise<void>((resolve, reject) => {
        audio.onplay = () => options.onStart?.();
        audio.onended = () => {
          this.cleanupAudio();
          options.onEnd?.();
          resolve();
        };
        audio.onerror = () => {
          const err = new Error('Audio playback failed');
          this.cleanupAudio();
          options.onError?.(err);
          reject(err);
        };
        audio.play().catch((err: unknown) => {
          const error = err instanceof Error ? err : new Error(String(err));
          this.cleanupAudio();
          options.onError?.(error);
          reject(error);
        });
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return;
      }

      const error = err instanceof Error ? err : new Error(String(err));
      options.onError?.(error);

      if (
        options.fallbackToBrowserSpeech !== false &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        await this.speakWithBrowserSynthesis(trimmed, options);
        return;
      }

      throw error;
    }
  }

  private speakWithBrowserSynthesis(text: string, options: TtsSpeakOptions): Promise<void> {
    return new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.onstart = () => options.onStart?.();
        utterance.onend = () => {
          options.onEnd?.();
          resolve();
        };
        utterance.onerror = () => {
          options.onEnd?.();
          resolve();
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        options.onEnd?.();
        resolve();
      }
    });
  }

  stop(): void {
    this.abortController?.abort();
    this.abortController = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.cleanupAudio();
  }

  private cleanupAudio(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
