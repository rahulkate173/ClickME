import type { WorkerEnv } from './env.js';
import { handleAgent } from './routes/agent.js';
import { handleHealth } from './routes/health.js';
import { handleSttToken, handleSttTranscribe, handleSttWebSocketProxy } from './routes/stt.js';
import { handleTts } from './routes/tts.js';
import {
  SlidingRateLimiter,
  buildCorsHeaders,
  isAuthorized,
  isOriginAllowed,
  jsonResponse,
} from './security.js';

export function createWorkerHandler() {
  const rateLimiter = new SlidingRateLimiter();

  return {
    async fetch(request: Request, env: WorkerEnv, ctx?: ExecutionContext): Promise<Response> {
      const url = new URL(request.url);
      const origin = request.headers.get('Origin');

      if (request.method === 'OPTIONS') {
        if (origin && !isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
          return jsonResponse({ error: 'Origin not allowed' }, 403, null);
        }
        return new Response(null, {
          status: 204,
          headers: buildCorsHeaders(origin),
        });
      }

      if (url.pathname === '/api/health' && request.method === 'GET') {
        if (origin && !isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
          return jsonResponse({ error: 'Origin not allowed' }, 403, null);
        }
        return handleHealth(env, origin);
      }

      if (origin && !isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
        return jsonResponse({ error: 'Origin not allowed' }, 403, null);
      }

      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401, origin);
      }

      const maxRequests = Math.max(1, Number(env.RATE_LIMIT_MAX_REQUESTS || 60));
      const windowMs = Math.max(1000, Number(env.RATE_LIMIT_WINDOW_MS || 60_000));
      const clientKey =
        request.headers.get('CF-Connecting-IP') ||
        request.headers.get('X-Forwarded-For') ||
        origin ||
        'anonymous';

      const rate = rateLimiter.check(clientKey, maxRequests, windowMs);
      if (!rate.allowed) {
        return jsonResponse(
          { error: 'Rate limit exceeded' },
          429,
          origin,
          { 'Retry-After': String(rate.retryAfterSec) },
        );
      }

      if (url.pathname === '/api/stt/token' && request.method === 'POST') {
        return handleSttToken(request, env, origin);
      }

      if (url.pathname === '/api/stt/ws' && request.method === 'GET') {
        return handleSttWebSocketProxy(request, env, origin);
      }

      if (url.pathname === '/api/stt/transcribe' && request.method === 'POST') {
        return handleSttTranscribe(request, env, origin);
      }

      if (url.pathname === '/api/agent' && request.method === 'POST') {
        return handleAgent(request, env, origin, ctx);
      }

      if (url.pathname === '/api/tts' && request.method === 'POST') {
        return handleTts(request, env, origin);
      }

      return jsonResponse({ error: 'Not found' }, 404, origin);
    },
  };
}

export default createWorkerHandler();
