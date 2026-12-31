import type { AgentRequestPayload } from '@clickme/shared';

export class ContextBuilder {
  build(input: AgentRequestPayload): AgentRequestPayload {
    return {
      prompt: input.prompt.trim(),
      pageContext: input.pageContext,
      tabs: input.tabs,
      history: input.history.slice(-15),
    };
  }
}
