import type { AgentResponse } from '@clickme/shared';
import { IntentParser } from './intent-parser.js';

export class ResponseHandler {
  private readonly parser = new IntentParser();

  handle(rawText: string): AgentResponse {
    return this.parser.parse(rawText);
  }
}
