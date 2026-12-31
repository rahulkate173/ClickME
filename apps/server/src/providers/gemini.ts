import { GeminiProvider } from '@clickme/ai-core';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';
import { env } from '../config/env.js';

export class GeminiService {
  private readonly provider = new GeminiProvider({ apiKey: env.GEMINI_API_KEY });

  async plan(request: AgentRequestPayload): Promise<AgentResponse> {
    return this.provider.generatePlan(request);
  }
}
