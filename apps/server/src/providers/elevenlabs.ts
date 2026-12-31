import { DEFAULT_ELEVENLABS_VOICE_ID } from '@clickme/shared';
import { env } from '../config/env.js';

export class ElevenLabsService {
  async synthesizeStream(text: string, voiceId = DEFAULT_ELEVENLABS_VOICE_ID): Promise<Response> {
    return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream`, {
      method: 'POST',
      headers: {
        Accept: 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': env.ELEVENLABS_API_KEY,
      },
      body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5' }),
    });
  }
}
