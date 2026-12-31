import type { WorkerEnv } from './env.js';

export function cleanApiKey(raw?: string | null): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (/^bearer\s+/i.test(val)) {
    val = val.replace(/^bearer\s+/i, '').trim();
  }
  if (/^your_.*_key$/i.test(val)) {
    return '';
  }
  return val;
}

export function isOriginAllowed(origin: string | null, allowedOriginsConfig?: string): boolean {
  if (!origin) return false;

  const trimmedConfig = (allowedOriginsConfig ?? '').trim();
  if (trimmedConfig) {
    const allowed = trimmedConfig
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    return allowed.includes(origin.replace(/\/+$/, ''));
  }

  // Default policy when ALLOWED_ORIGINS is not explicitly pinned:
  // permit Chrome extension origins and local development servers only.
  return (
    origin.startsWith('chrome-extension://') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  );
}

export function buildCorsHeaders(origin: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, X-ClickME-Token, X-LLM-Provider, X-STT-Provider, X-Gemini-Key, X-Groq-Key, X-AssemblyAI-Key, X-Gradium-Key, X-ElevenLabs-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  origin: string | null = null,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(origin),
      ...extraHeaders,
    },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isAuthorized(request: Request, env: WorkerEnv): boolean {
  const expected = env.PROXY_AUTH_TOKEN?.trim();
  if (!expected) return true;

  const headerToken = request.headers.get('X-ClickME-Token')?.trim();
  if (headerToken && constantTimeEqual(headerToken, expected)) {
    return true;
  }

  const authHeader = request.headers.get('Authorization')?.trim();
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (constantTimeEqual(bearer, expected)) {
      return true;
    }
  }

  return false;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export class SlidingRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  check(key: string, maxRequests: number, windowMs: number, now = Date.now()): {
    allowed: boolean;
    retryAfterSec: number;
  } {
    const existing = this.buckets.get(key);
    if (!existing || now >= existing.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }
}
