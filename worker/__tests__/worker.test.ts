import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiProvider, GroqProvider } from '@clickme/ai-core';
import { createWorkerHandler } from '../src/index.js';
import type { WorkerEnv } from '../src/env.js';

const baseEnv: WorkerEnv = {
  LLM_PROVIDER: 'gemini',
  GEMINI_MODEL: 'gemini-2.5-flash',
  GROQ_MODEL: 'llama-3.3-70b-versatile',
  STT_PROVIDER: 'assemblyai',
  GEMINI_API_KEY: 'gem-key',
  GROQ_API_KEY: 'grok-key',
  ASSEMBLYAI_API_KEY: 'aai-key',
  ELEVENLABS_API_KEY: 'el-key',
  RATE_LIMIT_MAX_REQUESTS: '10',
  RATE_LIMIT_WINDOW_MS: '60000',
};

const agentBody = {
  prompt: 'Scroll down',
  pageContext: {
    url: 'https://example.com',
    title: 'Example',
    viewport: { width: 1280, height: 720 },
    scroll: { x: 0, y: 0, maxScrollY: 1000 },
    elements: [],
  },
  tabs: [],
  history: [],
};

describe('ClickME Cloudflare Worker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns health status including langsmith status', async () => {
    const app = createWorkerHandler();
    const res = await app.fetch(new Request('https://proxy.test/api/health'), baseEnv);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      llmProvider: string;
      langsmithTracing: boolean;
    };
    expect(body.ok).toBe(true);
    expect(body.llmProvider).toBe('gemini');
    expect(body.langsmithTracing).toBe(false);
  });

  it('blocks disallowed web origins and allows chrome-extension origins', async () => {
    const app = createWorkerHandler();

    const blocked = await app.fetch(
      new Request('https://proxy.test/api/health', {
        headers: { Origin: 'https://malicious.example' },
      }),
      baseEnv,
    );
    expect(blocked.status).toBe(403);

    const allowed = await app.fetch(
      new Request('https://proxy.test/api/health', {
        headers: { Origin: 'chrome-extension://abcdefghijklmnop' },
      }),
      baseEnv,
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(
      'chrome-extension://abcdefghijklmnop',
    );
  });

  it('enforces PROXY_AUTH_TOKEN when configured', async () => {
    const app = createWorkerHandler();
    const protectedEnv: WorkerEnv = { ...baseEnv, PROXY_AUTH_TOKEN: 'secret-token-123' };

    const unauth = await app.fetch(
      new Request('https://proxy.test/api/stt/token', {
        method: 'POST',
        headers: { Origin: 'chrome-extension://ext1' },
      }),
      protectedEnv,
    );
    expect(unauth.status).toBe(401);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ token: 'temp-aai-token', expires_in_seconds: 120 }), {
          status: 200,
        }),
      ),
    );

    const authed = await app.fetch(
      new Request('https://proxy.test/api/stt/token', {
        method: 'POST',
        headers: {
          Origin: 'chrome-extension://ext1',
          'X-ClickME-Token': 'secret-token-123',
        },
      }),
      protectedEnv,
    );
    expect(authed.status).toBe(200);
    const data = (await authed.json()) as { token: string; provider: string };
    expect(data.provider).toBe('assemblyai');
    expect(data.token).toBe('temp-aai-token');
  });

  it('enforces sliding window rate limits', async () => {
    const app = createWorkerHandler();
    const tightEnv: WorkerEnv = { ...baseEnv, RATE_LIMIT_MAX_REQUESTS: '2' };

    for (let i = 0; i < 2; i++) {
      const ok = await app.fetch(
        new Request('https://proxy.test/api/tts', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '1.2.3.4' },
          body: JSON.stringify({}),
        }),
        tightEnv,
      );
      expect(ok.status).toBe(400);
    }

    const limited = await app.fetch(
      new Request('https://proxy.test/api/tts', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '1.2.3.4' },
        body: JSON.stringify({}),
      }),
      tightEnv,
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
  });

  it('routes /api/agent to Gemini LangGraph provider and schedules LangSmith flush', async () => {
    const app = createWorkerHandler();
    const spy = vi.spyOn(GeminiProvider.prototype, 'generatePlan').mockResolvedValue({
      thought: 'Scroll down to read more',
      spoken_response: 'Scrolling down.',
      done: false,
      requires_confirmation: false,
      actions: [{ type: 'scroll', direction: 'down', amount: 400 }],
    });

    const waitUntil = vi.fn();
    const mockCtx = { waitUntil } as unknown as ExecutionContext;
    const tracedEnv: WorkerEnv = {
      ...baseEnv,
      LANGSMITH_TRACING: 'true',
      LANGSMITH_API_KEY: 'ls-test-key',
      LANGSMITH_PROJECT: 'clickme-test',
    };

    const res = await app.fetch(
      new Request('https://proxy.test/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentBody),
      }),
      tracedEnv,
      mockCtx,
    );

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[1]?.callbacks).toHaveLength(1);
    expect(waitUntil).toHaveBeenCalledTimes(1);

    const plan = (await res.json()) as { actions: Array<{ type: string }> };
    expect(plan.actions[0].type).toBe('scroll');
  });

  it('routes /api/agent to Groq LangGraph provider when LLM_PROVIDER=groq', async () => {
    const app = createWorkerHandler();
    const spy = vi.spyOn(GroqProvider.prototype, 'generatePlan').mockResolvedValue({
      thought: 'Done',
      spoken_response: 'All set via Groq.',
      done: true,
      requires_confirmation: false,
      actions: [],
    });

    const res = await app.fetch(
      new Request('https://proxy.test/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentBody),
      }),
      { ...baseEnv, LLM_PROVIDER: 'groq' },
    );

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    const plan = (await res.json()) as { spoken_response: string; done: boolean };
    expect(plan.spoken_response).toBe('All set via Groq.');
    expect(plan.done).toBe(true);
  });

  it('supports user-supplied API key headers for Groq, AssemblyAI, and ElevenLabs', async () => {
    const app = createWorkerHandler();
    const emptyEnv: WorkerEnv = {
      RATE_LIMIT_MAX_REQUESTS: '20',
      RATE_LIMIT_WINDOW_MS: '60000',
    };

    const groqSpy = vi.spyOn(GroqProvider.prototype, 'generatePlan').mockResolvedValue({
      thought: 'Using BYOK Groq key',
      spoken_response: 'Done with your Groq key.',
      done: true,
      requires_confirmation: false,
      actions: [],
    });

    const agentRes = await app.fetch(
      new Request('https://proxy.test/api/agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-LLM-Provider': 'auto',
          'X-Groq-Key': 'user-groq-key',
        },
        body: JSON.stringify(agentBody),
      }),
      emptyEnv,
    );
    expect(agentRes.status).toBe(200);
    expect(groqSpy).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ token: 'user-aai-token', expires_in_seconds: 120 }), {
          status: 200,
        }),
      ),
    );
    const sttRes = await app.fetch(
      new Request('https://proxy.test/api/stt/token', {
        method: 'POST',
        headers: {
          'X-STT-Provider': 'assemblyai',
          'X-AssemblyAI-Key': 'user-aai-key',
        },
      }),
      emptyEnv,
    );
    expect(sttRes.status).toBe(200);
    const sttJson = (await sttRes.json()) as { token: string };
    expect(sttJson.token).toBe('user-aai-token');
  });

  it('streams audio/mpeg from /api/tts', async () => {
    const app = createWorkerHandler();
    const audioBytes = new Uint8Array([0x49, 0x44, 0x33]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(audioBytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        }),
      ),
    );

    const res = await app.fetch(
      new Request('https://proxy.test/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello user!' }),
      }),
      baseEnv,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg');
    const buf = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(buf)).toEqual([0x49, 0x44, 0x33]);
  });
});
