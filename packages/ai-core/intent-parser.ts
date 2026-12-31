import { parseAgentResponse, type AgentResponse } from '@clickme/shared';

export class IntentParser {
  parse(rawText: string): AgentResponse {
    const trimmed = rawText.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonString = fenceMatch ? fenceMatch[1].trim() : trimmed;

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      const start = jsonString.indexOf('{');
      const end = jsonString.lastIndexOf('}');
      if (start !== -1 && end > start) {
        parsed = JSON.parse(jsonString.slice(start, end + 1));
      } else {
        throw new Error(`Invalid JSON from LLM: ${trimmed.slice(0, 200)}`);
      }
    }

    return parseAgentResponse(parsed);
  }
}
