import { GrokProvider } from '@clickme/ai-core';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';
import { env } from '../config/env.js';

export class GrokService {
  private readonly provider = new GrokProvider({ apiKey: env.GROK_API_KEY });

  async plan(request: AgentRequestPayload): Promise<AgentResponse> {
    return this.provider.generatePlan(request);
  }
}
