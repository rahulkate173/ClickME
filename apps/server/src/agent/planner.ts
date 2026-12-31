import { GeminiProvider, type LlmProvider, type PlanExecutionOptions } from '@clickme/ai-core';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';

export class Planner {
  constructor(private readonly provider: LlmProvider) {}

  async plan(
    request: AgentRequestPayload,
    options?: PlanExecutionOptions,
  ): Promise<AgentResponse> {
    return this.provider.generatePlan(request, options);
  }
}

export function createDefaultPlanner(apiKey: string, model?: string): Planner {
  return new Planner(new GeminiProvider({ apiKey, model }));
}
