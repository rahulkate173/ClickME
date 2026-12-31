import type { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import type { AgentRequestPayload, AgentResponse } from '@clickme/shared';

export interface PlanExecutionOptions {
  callbacks?: BaseCallbackHandler[];
  runName?: string;
  metadata?: Record<string, unknown>;
  tags?: string[];
}

export interface LlmProvider {
  readonly name: string;
  generate(prompt: string): Promise<string>;
  generatePlan(request: AgentRequestPayload, options?: PlanExecutionOptions): Promise<AgentResponse>;
  getChatModel?(): BaseChatModel;
}
