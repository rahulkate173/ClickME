export interface TranscribeOptions {
  proxyUrl: string;
  authToken?: string;
  assemblyaiApiKey?: string;
  signal?: AbortSignal;
}

export class SpeechRecognition {
  async transcribeBlob(blob: Blob, options: TranscribeOptions): Promise<string> {
    const base = options.proxyUrl.replace(/\/+$/, '');
    const form = new FormData();
    form.append('audio', blob, 'recording.webm');

    const headers: Record<string, string> = {};
    if (options.authToken) {
      headers['X-ClickME-Token'] = options.authToken;
    }
    if (options.assemblyaiApiKey) {
      headers['X-AssemblyAI-Key'] = options.assemblyaiApiKey;
    }

    const response = await fetch(`${base}/api/stt/transcribe`, {
      method: 'POST',
      headers,
      body: form,
      signal: options.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Transcription failed (${response.status}): ${text}`);
    }

    const data = (await response.json()) as { transcript?: string };
    return (data.transcript ?? '').trim();
  }
}
