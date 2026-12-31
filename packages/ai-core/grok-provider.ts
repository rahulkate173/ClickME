import {
  GROK_AGENT_RESPONSE_SCHEMA,
  type AgentRequestPayload,
  type AgentResponse,
} from '@clickme/shared';
import type { LlmProvider } from './llm-provider.js';
import { PromptBuilder } from './prompt-builder.js';
import { ResponseHandler } from './response-handler.js';

export interface GrokProviderOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export class GrokProvider implements LlmProvider {
  readonly name = 'grok';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly promptBuilder = new PromptBuilder();
  private readonly responseHandler = new ResponseHandler();

  constructor(options: GrokProviderOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? 'grok-3-mini';
    this.baseUrl = options.baseUrl ?? 'https://api.x.ai/v1';
  }

  async generate(prompt: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('GROK_API_KEY is not configured');
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Grok API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Grok API returned an empty response');
    }
    return text;
  }

  async generatePlan(request: AgentRequestPayload): Promise<AgentResponse> {
    if (!this.apiKey) {
      throw new Error('GROK_API_KEY is not configured');
    }

    const systemInstruction = this.promptBuilder.buildSystemInstruction();
    const userPrompt = this.promptBuilder.buildUserPrompt(request);

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'clickme_agent_response',
            strict: true,
            schema: GROK_AGENT_RESPONSE_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Grok API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error('Grok API returned no message content');
    }

    return this.responseHandler.handle(rawText);
  }
}
