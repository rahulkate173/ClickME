export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  LLM_PROVIDER: process.env.LLM_PROVIDER ?? 'gemini',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
  GROQ_API_KEY: process.env.GROQ_API_KEY ?? '',
  GROK_API_KEY: process.env.GROK_API_KEY ?? '',
  ASSEMBLYAI_API_KEY: process.env.ASSEMBLYAI_API_KEY ?? '',
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY ?? '',
  LANGSMITH_TRACING: process.env.LANGSMITH_TRACING === 'true',
  LANGSMITH_API_KEY: process.env.LANGSMITH_API_KEY ?? '',
  LANGSMITH_PROJECT: process.env.LANGSMITH_PROJECT ?? 'clickme-agent',
  LANGSMITH_ENDPOINT: process.env.LANGSMITH_ENDPOINT ?? 'https://api.smith.langchain.com',
};
