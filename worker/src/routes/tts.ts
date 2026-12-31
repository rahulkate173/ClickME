import { DEFAULT_ELEVENLABS_VOICE_ID, TtsRequestSchema } from '@clickme/shared';
import type { WorkerEnv } from '../env.js';
import { buildCorsHeaders, cleanApiKey, jsonResponse } from '../security.js';

export async function handleTts(
  request: Request,
  env: WorkerEnv,
  origin: string | null,
): Promise<Response> {
  const headerKey = cleanApiKey(request.headers.get('X-ElevenLabs-Key'));
  const envKey = cleanApiKey(env.ELEVENLABS_API_KEY);
  const elevenlabsKey = headerKey || envKey;
  if (!elevenlabsKey) {
    return jsonResponse({ error: 'ELEVENLABS_API_KEY is not configured' }, 503, origin);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400, origin);
  }

  const parsed = TtsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      { error: 'Validation failed', details: parsed.error.flatten() },
      400,
      origin,
    );
  }

  const voiceId = parsed.data.voiceId || env.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID;
  const modelId = env.ELEVENLABS_MODEL_ID || 'eleven_flash_v2_5';
  const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`;

  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'audio/mpeg',
      'Content-Type': 'application/json',
      'xi-api-key': elevenlabsKey,
    },
    body: JSON.stringify({
      text: parsed.data.text,
      model_id: modelId,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text();
    console.error(`[ClickME TTS] ElevenLabs ${upstream.status}: ${errText}`);
    return jsonResponse(
      { error: `ElevenLabs TTS failed (${upstream.status}): ${errText}` },
      502,
      origin,
    );
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(origin),
    },
  });
}
