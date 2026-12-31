import {
  GeminiProvider,
  GrokProvider,
  GroqProvider,
  createLangSmithObservability,
} from '@clickme/ai-core';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';
import { env } from '../config/env.js';
import { ContextBuilder } from './context-builder.js';
import { Planner } from './planner.js';

export class Orchestrator {
  private readonly contextBuilder = new ContextBuilder();

  async runStep(input: AgentRequestPayload): Promise<AgentResponse> {
    const context = this.contextBuilder.build(input);
    const providerName = env.LLM_PROVIDER.toLowerCase();
    const provider =
      providerName === 'groq'
        ? new GroqProvider({ apiKey: env.GROQ_API_KEY })
        : providerName === 'grok'
          ? new GrokProvider({ apiKey: env.GROK_API_KEY })
          : new GeminiProvider({ apiKey: env.GEMINI_API_KEY });

    const observability = createLangSmithObservability({
      enabled: env.LANGSMITH_TRACING,
      apiKey: env.LANGSMITH_API_KEY,
      projectName: env.LANGSMITH_PROJECT,
      endpoint: env.LANGSMITH_ENDPOINT,
      tags: ['clickme', 'node-server', provider.name],
    });

    try {
      return await new Planner(provider).plan(context, {
        callbacks: observability.tracer ? [observability.tracer] : undefined,
      });
    } finally {
      await observability.flush().catch(() => {});
    }
  }
}
