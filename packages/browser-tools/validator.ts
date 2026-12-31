import { AgentActionSchema, type AgentAction } from '@clickme/shared';

export class ToolValidator {
  validate(action: unknown): AgentAction {
    return AgentActionSchema.parse(action);
  }
}
