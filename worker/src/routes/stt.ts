import { SttTokenRequestSchema } from '@clickme/shared';
import type { WorkerEnv } from '../env.js';
import { cleanApiKey, jsonResponse } from '../security.js';

const gradiumSessions = new Map<string, { apiKey: string; expiresAt: number }>();

function cleanupGradiumSessions(now = Date.now()) {
  for (const [id, entry] of gradiumSessions.entries()) {
    if (entry.expiresAt <= now) {
      gradiumSessions.delete(id);
    }
  }
}

export async function handleSttToken(
  request: Request,
  env: WorkerEnv,
  origin: string | null,
): Promise<Response> {
  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as Record<string, unknown>;
    }
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400, origin);
  }

  const parsed = SttTokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: 'Invalid STT token parameters' }, 400, origin);
  }

  const assemblyKey =
    cleanApiKey(request.headers.get('X-AssemblyAI-Key')) || cleanApiKey(env.ASSEMBLYAI_API_KEY);
  const gradiumKey =
    cleanApiKey(request.headers.get('X-Gradium-Key')) || cleanApiKey(env.GRADIUM_API_KEY);

  const requestedProvider = (
    request.headers.get('X-STT-Provider') ||
    env.STT_PROVIDER ||
    'assemblyai'
  ).toLowerCase();

  const sttProvider =
    requestedProvider === 'gradium' || (!assemblyKey && gradiumKey) ? 'gradium' : 'assemblyai';

  if (sttProvider === 'gradium') {
    if (!gradiumKey) {
      return jsonResponse({ error: 'GRADIUM_API_KEY is not configured' }, 503, origin);
    }
    cleanupGradiumSessions();
    const sessionId = crypto.randomUUID();
    gradiumSessions.set(sessionId, {
      apiKey: gradiumKey,
      expiresAt: Date.now() + 120_000,
    });
    return jsonResponse(
      {
        provider: 'gradium',
        wsUrl: `/api/stt/ws?session=${encodeURIComponent(sessionId)}`,
      },
      200,
      origin,
    );
  }

  if (!assemblyKey) {
    return jsonResponse({ error: 'ASSEMBLYAI_API_KEY is not configured' }, 503, origin);
  }

  const expiresInSeconds = parsed.data.expiresInSeconds ?? 120;
  const upstream = await fetch('https://token.assemblyai.com/v1/token', {
    method: 'POST',
    headers: {
      Authorization: assemblyKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      product: 'streaming',
      expires_in_seconds: expiresInSeconds,
    }),
  });

  if (!upstream.ok) {
    const detail = await upstream.text();
    return jsonResponse(
      { error: `AssemblyAI token mint failed (${upstream.status}): ${detail}` },
      502,
      origin,
    );
  }

  const data = (await upstream.json()) as { token: string; expires_in_seconds?: number };
  return jsonResponse(
    {
      provider: 'assemblyai',
      token: data.token,
      wsUrl: 'wss://streaming.assemblyai.com/v3/ws',
      expiresInSeconds: data.expires_in_seconds ?? expiresInSeconds,
    },
    200,
    origin,
  );
}

export async function handleSttWebSocketProxy(
  request: Request,
  env: WorkerEnv,
  origin: string | null,
): Promise<Response> {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426, origin);
  }

  cleanupGradiumSessions();
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session');
  const sessionEntry = sessionId ? gradiumSessions.get(sessionId) : undefined;
  if (sessionId && sessionEntry) {
    gradiumSessions.delete(sessionId);
  }

  const gradiumKey = sessionEntry?.apiKey || env.GRADIUM_API_KEY;
  if (!gradiumKey) {
    return jsonResponse({ error: 'GRADIUM_API_KEY is not configured' }, 503, origin);
  }

  return fetch('https://api.gradium.ai/api/speech/asr', {
    headers: {
      Upgrade: 'websocket',
      'x-api-key': gradiumKey,
    },
  });
}

export async function handleSttTranscribe(
  request: Request,
  env: WorkerEnv,
  origin: string | null,
): Promise<Response> {
  const assemblyKey =
    cleanApiKey(request.headers.get('X-AssemblyAI-Key')) || cleanApiKey(env.ASSEMBLYAI_API_KEY);
  if (!assemblyKey) {
    return jsonResponse({ error: 'ASSEMBLYAI_API_KEY is not configured' }, 503, origin);
  }

  let audioBytes: ArrayBuffer;
  const contentType = request.headers.get('Content-Type') ?? '';

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    const file = form.get('audio');
    if (!file || !(file instanceof Blob)) {
      return jsonResponse({ error: 'Missing "audio" file field' }, 400, origin);
    }
    audioBytes = await file.arrayBuffer();
  } else {
    audioBytes = await request.arrayBuffer();
  }

  if (audioBytes.byteLength === 0) {
    return jsonResponse({ error: 'Audio payload is empty' }, 400, origin);
  }

  const uploadRes = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: {
      Authorization: assemblyKey,
      'Content-Type': 'application/octet-stream',
    },
    body: audioBytes,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    return jsonResponse({ error: `AssemblyAI upload failed: ${errText}` }, 502, origin);
  }

  const { upload_url } = (await uploadRes.json()) as { upload_url: string };

  const transcriptRes = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: {
      Authorization: assemblyKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audio_url: upload_url,
      speech_models: ['universal-2'],
    }),
  });

  if (!transcriptRes.ok) {
    const errText = await transcriptRes.text();
    return jsonResponse({ error: `AssemblyAI transcript failed: ${errText}` }, 502, origin);
  }

  const { id } = (await transcriptRes.json()) as { id: string };

  const pollUrl = `https://api.assemblyai.com/v2/transcript/${encodeURIComponent(id)}`;
  for (let attempt = 0; attempt < 40; attempt++) {
    const pollRes = await fetch(pollUrl, {
      headers: { Authorization: assemblyKey },
    });
    if (!pollRes.ok) {
      return jsonResponse({ error: `AssemblyAI polling failed (${pollRes.status})` }, 502, origin);
    }

    const result = (await pollRes.json()) as {
      status: 'queued' | 'processing' | 'completed' | 'error';
      text?: string;
      error?: string;
    };

    if (result.status === 'completed') {
      return jsonResponse({ transcript: result.text ?? '' }, 200, origin);
    }
    if (result.status === 'error') {
      return jsonResponse({ error: result.error ?? 'Transcription error' }, 502, origin);
    }

    await new Promise((r) => setTimeout(r, 500));
  }

  return jsonResponse({ error: 'Transcription timed out' }, 504, origin);
}
