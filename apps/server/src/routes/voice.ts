import { TtsRequestSchema } from '@clickme/shared';
import { AssemblyAIService } from '../providers/assemblyai.js';
import { ElevenLabsService } from '../providers/elevenlabs.js';

export async function handleVoiceRequest(mode: 'token' | 'tts', body?: unknown) {
  if (mode === 'token') {
    return new AssemblyAIService().createStreamingToken();
  }
  const parsed = TtsRequestSchema.parse(body);
  return new ElevenLabsService().synthesizeStream(parsed.text, parsed.voiceId);
}
