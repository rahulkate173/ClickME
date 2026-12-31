import type { WorkerEnv } from '../env.js';
import { jsonResponse } from '../security.js';

export function handleHealth(env: WorkerEnv, origin: string | null): Response {
  return jsonResponse(
    {
      ok: true,
      service: 'clickme-proxy',
      llmProvider: (env.LLM_PROVIDER || 'gemini').toLowerCase(),
      sttProvider: (env.STT_PROVIDER || 'assemblyai').toLowerCase(),
      langsmithTracing: env.LANGSMITH_TRACING === 'true' && Boolean(env.LANGSMITH_API_KEY),
      timestamp: new Date().toISOString(),
    },
    200,
    origin,
  );
}
