import { env } from '../config/env.js';

export class AssemblyAIService {
  async createStreamingToken(expiresInSeconds = 120) {
    const res = await fetch('https://token.assemblyai.com/v1/token', {
      method: 'POST',
      headers: {
        Authorization: env.ASSEMBLYAI_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ product: 'streaming', expires_in_seconds: expiresInSeconds }),
    });
    if (!res.ok) throw new Error(`AssemblyAI token error: ${res.status}`);
    return res.json() as Promise<{ token: string; expires_in_seconds: number }>;
  }
}
