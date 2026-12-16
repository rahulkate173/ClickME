import type { LlmProvider } from './llm-provider';

export class GeminiProvider implements LlmProvider {
  async generate(_prompt: string): Promise<string> {
    throw new Error('Not implemented');
  }
}
