export interface WorkerEnv {
  LLM_PROVIDER?: string;
  GEMINI_MODEL?: string;
  GROQ_MODEL?: string;
  GROK_MODEL?: string;
  STT_PROVIDER?: string;
  ELEVENLABS_VOICE_ID?: string;
  ELEVENLABS_MODEL_ID?: string;
  ALLOWED_ORIGINS?: string;
  RATE_LIMIT_MAX_REQUESTS?: string;
  RATE_LIMIT_WINDOW_MS?: string;

  // LangSmith Observability
  LANGSMITH_TRACING?: string;
  LANGSMITH_PROJECT?: string;
  LANGSMITH_ENDPOINT?: string;
  LANGSMITH_API_KEY?: string;

  // Secrets (configured via `wrangler secret put` or `.dev.vars`)
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  GROK_API_KEY?: string;
  ASSEMBLYAI_API_KEY?: string;
  GRADIUM_API_KEY?: string;
  ELEVENLABS_API_KEY?: string;
  PROXY_AUTH_TOKEN?: string;
}
