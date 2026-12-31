import { AgentRequestSchema } from '@clickme/shared';
import { Orchestrator } from '../agent/orchestrator.js';

export async function handleChatRequest(body: unknown) {
  const parsed = AgentRequestSchema.parse(body);
  return new Orchestrator().runStep(parsed);
}
