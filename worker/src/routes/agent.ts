import {
  GeminiProvider,
  GrokProvider,
  GroqProvider,
  createLangSmithObservability,
  type LlmProvider,
} from '@clickme/ai-core';
import { AgentRequestSchema } from '@clickme/shared';
import type { WorkerEnv } from '../env.js';
import { cleanApiKey, jsonResponse } from '../security.js';

function selectLlmProvider(
  request: Request,
  env: WorkerEnv,
): { llm: LlmProvider; keySource: 'extension' | 'worker_env' | 'none' } {
  const headerGemini = cleanApiKey(request.headers.get('X-Gemini-Key'));
  const envGemini = cleanApiKey(env.GEMINI_API_KEY);
  const geminiKey = headerGemini || envGemini;

  const headerGroq = cleanApiKey(request.headers.get('X-Groq-Key'));
  const envGroq = cleanApiKey(env.GROQ_API_KEY);
  const groqKey = headerGroq || envGroq;

  const grokKey = cleanApiKey(env.GROK_API_KEY);

  let provider = (request.headers.get('X-LLM-Provider') || env.LLM_PROVIDER || 'auto').toLowerCase();

  if (provider === 'auto') {
    if (geminiKey) {
      provider = 'gemini';
    } else if (groqKey) {
      provider = 'groq';
    } else {
      provider = (env.LLM_PROVIDER || 'gemini').toLowerCase();
    }
  }

  if (provider === 'groq') {
    return {
      llm: new GroqProvider({
        apiKey: groqKey,
        model: env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      }),
      keySource: headerGroq ? 'extension' : envGroq ? 'worker_env' : 'none',
    };
  }
  if (provider === 'grok') {
    return {
      llm: new GrokProvider({
        apiKey: grokKey,
        model: env.GROK_MODEL || 'grok-3-mini',
      }),
      keySource: grokKey ? 'worker_env' : 'none',
    };
  }
  return {
    llm: new GeminiProvider({
      apiKey: geminiKey,
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
    }),
    keySource: headerGemini ? 'extension' : envGemini ? 'worker_env' : 'none',
  };
}

export async function handleAgent(
  request: Request,
  env: WorkerEnv,
  origin: string | null,
  ctx?: ExecutionContext,
): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400, origin);
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return jsonResponse({ error: 'Request body must be a JSON object' }, 400, origin);
  }

  const obj = rawBody as Record<string, unknown>;
  const normalizedInput = {
    prompt: obj.prompt ?? obj.transcript,
    pageContext: obj.pageContext,
    tabs: obj.tabs ?? obj.tabList ?? [],
    history: obj.history ?? obj.actionHistory ?? [],
  };

  const parsed = AgentRequestSchema.safeParse(normalizedInput);
  if (!parsed.success) {
    return jsonResponse(
      {
        error: 'Validation failed',
        details: parsed.error.flatten(),
      },
      400,
      origin,
    );
  }

  const { llm, keySource } = selectLlmProvider(request, env);
  const langsmithKey = cleanApiKey(env.LANGSMITH_API_KEY);
  const observability = createLangSmithObservability({
    enabled: env.LANGSMITH_TRACING === 'true' && Boolean(langsmithKey),
    apiKey: langsmithKey,
    projectName: env.LANGSMITH_PROJECT || 'clickme-agent',
    endpoint: env.LANGSMITH_ENDPOINT,
    metadata: {
      provider: llm.name,
      keySource,
      origin: origin ?? 'unknown',
      activeUrl: parsed.data.pageContext.url,
    },
    tags: ['clickme', 'worker', llm.name],
  });

  try {
    const plan = await llm.generatePlan(parsed.data, {
      callbacks: observability.tracer ? [observability.tracer] : undefined,
      runName: `clickme-agent-${llm.name}`,
      tags: ['clickme', 'langgraph', llm.name],
    });
    return jsonResponse(plan, 200, origin);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Agent planning failed';
    console.error(`[ClickME Agent] (${llm.name}, source=${keySource}):`, rawMsg);
    const message =
      rawMsg.includes('invalid_api_key') || rawMsg.includes('401')
        ? `${llm.name} rejected the API key (source: ${keySource}). Verify your ${llm.name.toUpperCase()} API key in ClickME Settings or worker/.dev.vars. (${rawMsg})`
        : rawMsg;
    const status = message.includes('not configured') ? 503 : 502;
    return jsonResponse({ error: message }, status, origin);
  } finally {
    if (observability.enabled) {
      const flushPromise = observability.flush().catch(() => {});
      if (ctx) {
        ctx.waitUntil(flushPromise);
      } else {
        await flushPromise;
      }
    }
  }
}
