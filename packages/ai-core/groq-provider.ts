import { ChatGroq } from '@langchain/groq';
import { HumanMessage } from '@langchain/core/messages';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';
import { AgentPlannerGraph } from './agent-graph.js';
import type { LlmProvider, PlanExecutionOptions } from './llm-provider.js';

export interface GroqProviderOptions {
  apiKey: string;
  model?: string;
  temperature?: number;
}

export class GroqProvider implements LlmProvider {
  readonly name = 'groq';
  private readonly apiKey: string;
  private readonly modelName: string;
  private readonly temperature: number;

  constructor(options: GroqProviderOptions) {
    this.apiKey = options.apiKey;
    this.modelName = options.model ?? 'llama-3.3-70b-versatile';
    this.temperature = options.temperature ?? 0.2;
  }

  getChatModel(): ChatGroq {
    if (!this.apiKey) {
      throw new Error('GROQ_API_KEY is not configured');
    }
    return new ChatGroq({
      apiKey: this.apiKey,
      model: this.modelName,
      temperature: this.temperature,
    });
  }

  async generate(prompt: string): Promise<string> {
    const model = this.getChatModel();
    const res = await model.invoke([new HumanMessage(prompt)]);
    return typeof res.content === 'string' ? res.content : JSON.stringify(res.content);
  }

  async generatePlan(
    request: AgentRequestPayload,
    options?: PlanExecutionOptions,
  ): Promise<AgentResponse> {
    const model = this.getChatModel();
    const graph = new AgentPlannerGraph(model, this.name);
    return graph.invoke(request, options);
  }
}
